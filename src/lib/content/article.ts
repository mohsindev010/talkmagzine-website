import "server-only";
import { cache } from "react";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type { Faq } from "@/db/schema";
import { env } from "@/lib/env";
import { addHeadingIds, readingMinutes } from "./html";
import { getCardsByIds, getLatest, isPublic, type StoryCard } from "./queries";
import { normalizePath } from "./routes";

/**
 * What a root-level path (/{slug}/) resolves to. The `routes` table is the single owner
 * of these paths, so an article and a page can never answer the same URL.
 */
export type Resolved =
  | { kind: "article"; id: number }
  | { kind: "page"; id: number }
  | { kind: "redirect"; destination: string; status: number }
  | { kind: "gone" }
  | null;

export const resolvePath = cache(async (rawPath: string): Promise<Resolved> => {
  const path = normalizePath(rawPath);
  const [route] = await db.select().from(s.routes).where(eq(s.routes.path, path));
  if (route?.refId && (route.kind === "article" || route.kind === "page")) return { kind: route.kind, id: route.refId };

  const [r] = await db
    .select({ destination: s.redirects.destination, status: s.redirects.statusCode })
    .from(s.redirects)
    .where(and(eq(s.redirects.source, path), eq(s.redirects.active, true)));
  if (r) return r.status === 410 ? { kind: "gone" } : { kind: "redirect", destination: r.destination, status: r.status };
  return null;
});

export type ArticleAuthor = { name: string; slug: string; bio: string | null; role: string | null; portrait: string | null };

export type ArticleView = {
  id: number;
  slug: string;
  path: string;
  canonical: string;
  title: string;
  deck: string | null;
  metaTitle: string;
  metaDescription: string | null;
  noindex: boolean;
  schemaType: string;
  publishedAt: Date;
  updatedAt: Date | null;
  readingMinutes: number;
  category: { name: string; slug: string } | null;
  authors: ArticleAuthor[];
  image: { url: string; absoluteUrl: string; alt: string; width: number | null; height: number | null } | null;
  bodyHtml: string;
  outline: { id: string; text: string }[];
  sources: { label: string; url?: string }[];
  disclosure: string | null;
  faqs: Faq[];
  customSchema: Record<string, unknown>[] | null;
};

const absolute = (url: string) => (/^https?:\/\//i.test(url) ? url : `${env.SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`);

/** A public article by id, shaped for the article page. Null when it isn't publicly visible. */
export const getArticle = cache(async (id: number): Promise<ArticleView | null> => {
  const [a] = await db
    .select({
      id: s.articles.id,
      slug: s.articles.slug,
      title: s.articles.title,
      excerpt: s.articles.excerpt,
      bodyHtml: s.articles.bodyHtml,
      bodyText: s.articles.bodyText,
      publishedAt: s.articles.publishedAt,
      editorialUpdatedAt: s.articles.editorialUpdatedAt,
      seoTitle: s.articles.seoTitle,
      seoDescription: s.articles.seoDescription,
      canonicalOverride: s.articles.canonicalOverride,
      noindex: s.articles.noindex,
      schemaType: s.articles.schemaType,
      sources: s.articles.sources,
      disclosure: s.articles.disclosure,
      faqs: s.articles.faqs,
      customSchema: s.articles.customSchema,
      categoryName: s.categories.name,
      categorySlug: s.categories.slug,
      mediaUrl: s.media.url,
      mediaLegacyUrl: s.media.legacyUrl,
      mediaAlt: s.media.alt,
      mediaWidth: s.media.width,
      mediaHeight: s.media.height,
    })
    .from(s.articles)
    .leftJoin(s.categories, eq(s.categories.id, s.articles.primaryCategoryId))
    .leftJoin(s.media, eq(s.media.id, s.articles.featuredMediaId))
    .where(and(eq(s.articles.id, id), isPublic()));
  if (!a) return null;

  const authors = await articleAuthors(a.id);
  return buildArticleView({ ...a, authors });
});

export async function articleAuthors(articleIdOrAuthorIds: number | number[]): Promise<ArticleAuthor[]> {
  const cols = { id: s.authors.id, name: s.authors.name, slug: s.authors.slug, bio: s.authors.bio, role: s.authors.editorialRole, portrait: s.media.url };
  if (Array.isArray(articleIdOrAuthorIds)) {
    if (!articleIdOrAuthorIds.length) return [];
    const rows = await db.select(cols).from(s.authors).leftJoin(s.media, eq(s.media.id, s.authors.portraitId)).where(inArray(s.authors.id, articleIdOrAuthorIds));
    return articleIdOrAuthorIds.flatMap((id) => rows.filter((r) => r.id === id)).map(({ id: _id, ...rest }) => rest);
  }
  const rows = await db
    .select(cols)
    .from(s.articleAuthors)
    .innerJoin(s.authors, eq(s.authors.id, s.articleAuthors.authorId))
    .leftJoin(s.media, eq(s.media.id, s.authors.portraitId))
    .where(eq(s.articleAuthors.articleId, articleIdOrAuthorIds))
    .orderBy(asc(s.articleAuthors.position));
  return rows.map(({ id: _id, ...rest }) => rest);
}

/** Everything the article template needs, from a stored article or from an editor draft (preview). */
export type ArticleSource = {
  id: number;
  slug: string;
  title: string;
  excerpt: string | null;
  bodyHtml: string;
  bodyText: string;
  publishedAt: Date | null;
  editorialUpdatedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalOverride: string | null;
  noindex: boolean;
  schemaType: string;
  sources: { label: string; url?: string }[];
  disclosure: string | null;
  faqs: Faq[];
  customSchema: Record<string, unknown>[] | null;
  categoryName: string | null;
  categorySlug: string | null;
  mediaUrl: string | null;
  mediaLegacyUrl: string | null;
  mediaAlt: string | null;
  mediaWidth: number | null;
  mediaHeight: number | null;
  authors: ArticleAuthor[];
};

export function buildArticleView(a: ArticleSource): ArticleView {
  const path = `/${a.slug}/`;
  const { html, outline } = addHeadingIds(a.bodyHtml, { prefix: "section-" });
  const imageUrl = a.mediaUrl ?? a.mediaLegacyUrl;
  // The deck under the headline: the editor's summary. WordPress excerpts are the opening
  // words of the body cut off mid-sentence, so they are only used when there is no summary.
  const deck = a.seoDescription?.trim() || a.excerpt?.trim() || null;

  return {
    id: a.id,
    slug: a.slug,
    path,
    canonical: a.canonicalOverride || absolute(path),
    title: a.title,
    deck,
    metaTitle: a.seoTitle?.trim() || a.title,
    metaDescription: deck,
    noindex: a.noindex,
    schemaType: a.schemaType,
    publishedAt: a.publishedAt ?? new Date(),
    updatedAt: a.editorialUpdatedAt,
    readingMinutes: readingMinutes(a.bodyText),
    category: a.categoryName && a.categorySlug ? { name: a.categoryName, slug: a.categorySlug } : null,
    authors: a.authors,
    image: imageUrl
      ? { url: imageUrl, absoluteUrl: absolute(imageUrl), alt: a.mediaAlt ?? "", width: a.mediaWidth, height: a.mediaHeight }
      : null,
    bodyHtml: html,
    // The design's outline lists the main sections (h2) only.
    outline: outline.filter((h) => h.level === 2 && h.text).map(({ id, text }) => ({ id, text })),
    sources: a.sources,
    disclosure: a.disclosure,
    faqs: a.faqs,
    customSchema: a.customSchema,
  };
}

/**
 * Related stories: the editor's picks first (article_related), then the newest public
 * stories from the same category, then the newest overall, never repeating the article.
 */
export async function getRelated(articleId: number, categorySlug: string | null, limit = 3): Promise<StoryCard[]> {
  const picked = await db
    .select({ id: s.articleRelated.relatedId })
    .from(s.articleRelated)
    .where(eq(s.articleRelated.articleId, articleId))
    .orderBy(asc(s.articleRelated.position));
  const out = (await getCardsByIds(picked.map((p) => p.id))).filter((c) => c.id !== articleId).slice(0, limit);
  if (out.length >= limit) return out;

  const exclude = [articleId, ...out.map((c) => c.id)];
  if (categorySlug) {
    const [cat] = await db.select({ id: s.categories.id }).from(s.categories).where(eq(s.categories.slug, categorySlug));
    if (cat) out.push(...(await getLatest({ limit: limit - out.length, categoryId: cat.id, excludeIds: exclude })));
  }
  if (out.length < limit) {
    out.push(...(await getLatest({ limit: limit - out.length, excludeIds: [articleId, ...out.map((c) => c.id)] })));
  }
  return out;
}

export type PageView = {
  id: number;
  path: string;
  canonical: string;
  title: string;
  metaTitle: string;
  metaDescription: string | null;
  noindex: boolean;
  bodyHtml: string;
  /** The body's headings (h2–h4) with their ids, for an "On this page" list. */
  outline: { id: string; text: string; level: number }[];
  updatedAt: Date | null;
  faqs: Faq[];
  customSchema: Record<string, unknown>[] | null;
};

/** Title and search-engine fields of a published page by path (used by the tool pages). */
export const getPageMeta = cache(async (path: string) => {
  const [p] = await db
    .select({ title: s.pages.title, seoTitle: s.pages.seoTitle, seoDescription: s.pages.seoDescription, noindex: s.pages.noindex })
    .from(s.pages)
    .where(and(eq(s.pages.path, normalizePath(path)), eq(s.pages.status, "published")));
  return p ?? null;
});

/** A published CMS page by its address (the tool pages keep their content in the CMS). */
export const getPageByPath = cache(async (path: string): Promise<PageView | null> => {
  const [p] = await db.select({ id: s.pages.id }).from(s.pages).where(eq(s.pages.path, normalizePath(path)));
  return p ? getPage(p.id) : null;
});

/** A published CMS page (About, Contact, policies…) by id. */
export const getPage = cache(async (id: number): Promise<PageView | null> => {
  const [p] = await db
    .select()
    .from(s.pages)
    .where(and(eq(s.pages.id, id), eq(s.pages.status, "published"), sql`${s.pages.publishedAt} <= now()`));
  if (!p) return null;
  const body = addHeadingIds(p.bodyHtml, { prefix: "section-" });
  return {
    id: p.id,
    path: p.path,
    canonical: absolute(p.path),
    title: p.title,
    metaTitle: p.seoTitle?.trim() || p.title,
    metaDescription: p.seoDescription?.trim() || null,
    noindex: p.noindex,
    bodyHtml: body.html,
    outline: body.outline,
    updatedAt: p.editorialUpdatedAt,
    faqs: p.faqs,
    customSchema: p.customSchema,
  };
});


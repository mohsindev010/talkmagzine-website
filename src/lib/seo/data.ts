import "server-only";
import { and, desc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { env } from "@/lib/env";
import { isPublic } from "@/lib/content/queries";
import { categoryHref } from "@/components/editorial/CategoryView";
import { TOOL_PAGES } from "@/components/editorial/ToolPage";
import { crawlerFileResponse, latest, renderSitemapIndex, renderUrlset, type UrlEntry } from "./render";

/**
 * What the sitemaps and llms.txt list: only addresses a search engine may index, by the same
 * rules the pages apply to themselves. Published and live, not marked noindex, not pointing
 * their canonical elsewhere, and for categories, indexable and holding at least one story.
 */

const absolute = (url: string) => (/^https?:\/\//i.test(url) ? url : `${env.SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`);

/** The sitemap protocol allows 50,000 URLs per file. */
const SITEMAP_MAX_URLS = 50_000;

export type IndexedArticle = { url: string; title: string; summary: string | null; lastModified: Date; image: string | null };

/** Indexable articles, newest first. */
export async function getIndexedArticles(limit = SITEMAP_MAX_URLS): Promise<IndexedArticle[]> {
  const ownUrl = sql`${env.SITE_URL} || '/' || ${s.articles.slug} || '/'`;
  const rows = await db
    .select({
      slug: s.articles.slug,
      title: s.articles.title,
      seoDescription: s.articles.seoDescription,
      excerpt: s.articles.excerpt,
      publishedAt: s.articles.publishedAt,
      editorialUpdatedAt: s.articles.editorialUpdatedAt,
      mediaUrl: s.media.url,
      mediaLegacyUrl: s.media.legacyUrl,
    })
    .from(s.articles)
    .leftJoin(s.media, eq(s.media.id, s.articles.featuredMediaId))
    .where(
      and(
        isPublic(),
        eq(s.articles.noindex, false),
        or(isNull(s.articles.canonicalOverride), eq(s.articles.canonicalOverride, ""), eq(s.articles.canonicalOverride, ownUrl)),
      ),
    )
    .orderBy(desc(s.articles.publishedAt), desc(s.articles.id))
    .limit(limit);
  return rows.map((r) => {
    const image = r.mediaUrl ?? r.mediaLegacyUrl;
    return {
      url: absolute(`/${r.slug}/`),
      title: r.title,
      summary: r.seoDescription?.trim() || r.excerpt?.trim() || null,
      lastModified: latest([r.publishedAt, r.editorialUpdatedAt])!,
      image: image ? absolute(image) : null,
    };
  });
}

export type IndexedPage = { url: string; path: string; title: string; summary: string | null; lastModified: Date | null; kind: "page" | "tool" };

/**
 * Tool pages first (/tools/ and the celebrity tools, whose copy may sit in a CMS page at the same
 * address), then CMS pages that the route registry serves at their address.
 */
export async function getIndexedPages(): Promise<IndexedPage[]> {
  const rows = await db
    .select({
      id: s.pages.id,
      path: s.pages.path,
      title: s.pages.title,
      seoDescription: s.pages.seoDescription,
      noindex: s.pages.noindex,
      publishedAt: s.pages.publishedAt,
      editorialUpdatedAt: s.pages.editorialUpdatedAt,
      routeKind: s.routes.kind,
      routeRef: s.routes.refId,
    })
    .from(s.pages)
    .leftJoin(s.routes, eq(s.routes.path, s.pages.path))
    .where(and(eq(s.pages.status, "published"), lte(s.pages.publishedAt, sql`now()`)))
    .orderBy(s.pages.title);
  const byPath = new Map(rows.map((r) => [r.path, r]));
  const toolPaths = Object.keys(TOOL_PAGES) as (keyof typeof TOOL_PAGES)[];

  const tools: IndexedPage[] = toolPaths.flatMap((path) => {
    const cms = byPath.get(path);
    if (cms?.noindex) return [];
    const fallback: { title: string; intro?: string; description?: string } = TOOL_PAGES[path];
    return [{
      url: absolute(path),
      path,
      title: cms?.title || fallback.title,
      summary: cms?.seoDescription?.trim() || fallback.intro || fallback.description || null,
      lastModified: cms ? latest([cms.publishedAt, cms.editorialUpdatedAt]) : null,
      kind: "tool" as const,
    }];
  });

  const pages: IndexedPage[] = rows
    .filter((r) => !r.noindex && r.routeKind === "page" && r.routeRef === r.id && !(r.path in TOOL_PAGES))
    .map((r) => ({
      url: absolute(r.path),
      path: r.path,
      title: r.title,
      summary: r.seoDescription?.trim() || null,
      lastModified: latest([r.publishedAt, r.editorialUpdatedAt]),
      kind: "page" as const,
    }));

  return [...tools, ...pages];
}

export type IndexedCategory = { url: string; name: string; summary: string | null; count: number; lastModified: Date | null };

/** Indexable categories with at least one public story, in menu order. */
export async function getIndexedCategories(): Promise<IndexedCategory[]> {
  const rows = await db
    .select({
      slug: s.categories.slug,
      name: s.categories.name,
      description: s.categories.description,
      seoDescription: s.categories.seoDescription,
      count: sql<number>`count(${s.articles.id})::int`,
      lastModified: sql`max(greatest(${s.articles.publishedAt}, ${s.articles.editorialUpdatedAt}))`.mapWith(s.articles.publishedAt),
    })
    .from(s.categories)
    .innerJoin(s.articles, and(eq(s.articles.primaryCategoryId, s.categories.id), isPublic()))
    .where(eq(s.categories.indexable, true))
    .groupBy(s.categories.id)
    .orderBy(s.categories.displayOrder, s.categories.name);
  return rows.map((r) => ({
    url: absolute(categoryHref(r.slug, 1)),
    name: r.name,
    summary: r.seoDescription?.trim() || r.description?.trim() || null,
    count: r.count,
    lastModified: r.lastModified ?? null,
  }));
}

/**
 * The child sitemaps listed in /sitemap_index.xml, named as on the old WordPress (Yoast) site
 * so addresses already submitted to search engines keep working.
 */
export const SITEMAPS = {
  "post-sitemap.xml": async (): Promise<UrlEntry[]> =>
    (await getIndexedArticles()).map((a) => ({ loc: a.url, lastmod: a.lastModified, images: a.image ? [a.image] : [] })),

  "page-sitemap.xml": async (): Promise<UrlEntry[]> => {
    const [newest] = await getIndexedArticles(1);
    const pages = await getIndexedPages();
    return [
      { loc: `${env.SITE_URL}/`, lastmod: newest?.lastModified ?? null },
      ...pages.map((p) => ({ loc: p.url, lastmod: p.lastModified })),
    ];
  },

  "category-sitemap.xml": async (): Promise<UrlEntry[]> =>
    (await getIndexedCategories()).map((c) => ({ loc: c.url, lastmod: c.lastModified })),
} as const;

export type SitemapName = keyof typeof SITEMAPS;

const XML = "application/xml; charset=utf-8";

/** One child sitemap, e.g. /post-sitemap.xml. */
export async function sitemapResponse(name: SitemapName): Promise<Response> {
  return crawlerFileResponse(renderUrlset(await SITEMAPS[name]()), XML);
}

/** /sitemap_index.xml: the child sitemaps that hold at least one URL, each with its newest change. */
export async function sitemapIndexResponse(): Promise<Response> {
  const names = Object.keys(SITEMAPS) as SitemapName[];
  const sets = await Promise.all(names.map(async (name) => ({ name, entries: await SITEMAPS[name]() })));
  const refs = sets
    .filter((set) => set.entries.length > 0)
    .map(({ name, entries }) => ({ loc: `${env.SITE_URL}/${name}`, lastmod: latest(entries.map((e) => e.lastmod)) }));
  return crawlerFileResponse(renderSitemapIndex(refs), XML);
}

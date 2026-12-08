import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { env } from "@/lib/env";
import { requireAdmin } from "@/lib/cms/auth";
import { loadArticleEditor, loadPageEditor } from "@/lib/cms/content";
import { parseFaqText } from "@/lib/cms/faq";
import { checkJsonLd } from "@/lib/cms/jsonld";
import { fromZonedInput } from "@/lib/cms/zoned";
import { articleAuthors, buildArticleView, type PageView } from "@/lib/content/article";
import { addHeadingIds, htmlToText, sanitizeBody } from "@/lib/content/html";
import { getCardsByIds, getLatest } from "@/lib/content/queries";
import { getSiteSettings } from "@/lib/content/settings";
import { ArticleTemplate, PageTemplate } from "@/components/article/ArticleTemplate";
import { SiteChrome } from "@/components/editorial/SiteChrome";

export const metadata: Metadata = { title: "Preview", robots: { index: false, follow: false } };

/**
 * Shows the latest saved version (the draft when there is one) exactly as the public
 * template will render it, with the site's header and footer.
 */
export default async function Preview({ params }: PageProps<"/admin/preview/[kind]/[id]">) {
  await requireAdmin();
  const { kind, id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || (kind !== "article" && kind !== "page")) notFound();
  const site = await getSiteSettings();

  if (kind === "page") {
    const data = await loadPageEditor(id);
    if (!data) notFound();
    const f = data.form;
    const custom = checkJsonLd(f.schemaText);
    const body = addHeadingIds(sanitizeBody(f.bodyHtml, { siteOrigin: env.SITE_URL }), { prefix: "section-" });
    const view: PageView = {
      id,
      path: `/${f.slug}/`,
      canonical: `${env.SITE_URL}/${f.slug}/`,
      title: f.title,
      metaTitle: f.seoTitle || f.title,
      metaDescription: f.seoDescription || null,
      noindex: f.noindex,
      bodyHtml: body.html,
      outline: body.outline,
      updatedAt: null,
      faqs: parseFaqText(f.faqText).faqs,
      customSchema: custom.ok ? custom.value : null,
    };
    return (
      <Frame editHref={`/admin/pages/${id}/`} state={data.hasDraft ? "your saved draft" : "the saved version"}>
        <PageTemplate page={view} />
      </Frame>
    );
  }

  const data = await loadArticleEditor(id);
  if (!data) notFound();
  const f = data.form;
  const [category] = f.categoryId ? await db.select({ name: s.categories.name, slug: s.categories.slug }).from(s.categories).where(eq(s.categories.id, f.categoryId)) : [];
  const [image] = f.featuredMediaId ? await db.select().from(s.media).where(eq(s.media.id, f.featuredMediaId)) : [];
  const body = sanitizeBody(f.bodyHtml, { siteOrigin: env.SITE_URL });
  const custom = checkJsonLd(f.schemaText);
  const view = buildArticleView({
    id,
    slug: f.slug,
    title: f.title,
    excerpt: f.summary || null,
    bodyHtml: body,
    bodyText: htmlToText(body),
    publishedAt: fromZonedInput(f.publishAt, site.editorialTimezone) ?? (data.publishedAt ? new Date(data.publishedAt) : new Date()),
    editorialUpdatedAt: null,
    seoTitle: f.seoTitle || null,
    seoDescription: f.seoDescription || null,
    canonicalOverride: f.canonicalOverride || null,
    noindex: f.noindex,
    schemaType: f.schemaType,
    sources: [],
    disclosure: f.disclosure || null,
    faqs: parseFaqText(f.faqText).faqs,
    customSchema: custom.ok ? custom.value : null,
    categoryName: category?.name ?? null,
    categorySlug: category?.slug ?? null,
    mediaUrl: image?.url ?? null,
    mediaLegacyUrl: image?.legacyUrl ?? null,
    mediaAlt: image?.alt ?? null,
    mediaWidth: image?.width ?? null,
    mediaHeight: image?.height ?? null,
    authors: await articleAuthors(f.authorIds),
  });

  const picked = (await getCardsByIds(f.relatedIds ?? [])).filter((c) => c.id !== id).slice(0, 3);
  const related = picked.length >= 3 ? picked : [...picked, ...(await getLatest({ limit: 3 - picked.length, excludeIds: [id, ...picked.map((p) => p.id)] }))];

  return (
    <Frame editHref={`/admin/articles/${id}/`} state={data.hasDraft ? "your saved draft" : data.state === "draft" ? "the saved draft" : "the saved version"}>
      <ArticleTemplate article={view} related={related} timeZone={site.editorialTimezone} siteName={site.name} />
    </Frame>
  );
}

function Frame({ children, editHref, state }: { children: React.ReactNode; editHref: string; state: string }) {
  return (
    <>
      <div
        role="status"
        style={{ position: "sticky", top: 0, zIndex: 100, background: "#ffd323", color: "#111", font: "600 0.9rem/1.4 var(--body)", padding: "0.55rem 1rem", display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap" }}
      >
        <span>Preview of {state}. Visitors don&apos;t see this until it is published.</span>
        <a href={editHref} style={{ textDecoration: "underline" }}>
          Back to the editor
        </a>
      </div>
      <SiteChrome>{children}</SiteChrome>
    </>
  );
}

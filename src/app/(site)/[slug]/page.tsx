import type { Metadata } from "next";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { getArticle, getPage, getRelated, resolvePath } from "@/lib/content/article";
import { getSiteSettings } from "@/lib/content/settings";
import { ArticleTemplate, PageTemplate } from "@/components/article/ArticleTemplate";

// Reads the CMS on every request so edits, publishing and withdrawal show immediately.
export const dynamic = "force-dynamic";

async function load(slug: string) {
  const resolved = await resolvePath(`/${slug}/`);
  if (resolved?.kind === "article") {
    const article = await getArticle(resolved.id);
    return article ? ({ kind: "article", article } as const) : null;
  }
  if (resolved?.kind === "page") {
    const page = await getPage(resolved.id);
    return page ? ({ kind: "page", page } as const) : null;
  }
  return null;
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const found = await load(slug);
  if (!found) return {};
  if (found.kind === "page") {
    const p = found.page;
    return {
      title: p.metaTitle,
      description: p.metaDescription ?? undefined,
      alternates: { canonical: p.canonical },
      ...(p.noindex ? { robots: { index: false, follow: true } } : {}),
    };
  }
  const a = found.article;
  const images = a.image ? [{ url: a.image.absoluteUrl, alt: a.image.alt || undefined }] : undefined;
  return {
    title: a.metaTitle,
    description: a.metaDescription ?? undefined,
    alternates: { canonical: a.canonical },
    ...(a.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      type: "article",
      title: a.title,
      description: a.metaDescription ?? undefined,
      url: a.canonical,
      publishedTime: a.publishedAt.toISOString(),
      modifiedTime: a.updatedAt?.toISOString(),
      authors: a.authors.map((x) => x.name),
      section: a.category?.name,
      images,
    },
    twitter: { card: "summary_large_image", title: a.title, description: a.metaDescription ?? undefined, images },
  };
}

export default async function SlugPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const resolved = await resolvePath(`/${slug}/`);
  if (resolved?.kind === "redirect") {
    if (resolved.status === 301 || resolved.status === 308) permanentRedirect(resolved.destination);
    redirect(resolved.destination);
  }
  const found = await load(slug);
  if (!found) notFound();
  // One address per story: /Some-Story/ redirects to /some-story/.
  const canonicalPath = found.kind === "article" ? found.article.path : found.page.path;
  if (`/${decodeURIComponent(slug)}/` !== canonicalPath) permanentRedirect(canonicalPath);

  const site = await getSiteSettings();
  if (found.kind === "page") return <PageTemplate page={found.page} />;
  const related = await getRelated(found.article.id, found.article.category?.slug ?? null);
  return <ArticleTemplate article={found.article} related={related} timeZone={site.editorialTimezone} siteName={site.name} />;
}

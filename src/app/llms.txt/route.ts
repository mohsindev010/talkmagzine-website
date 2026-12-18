import { env } from "@/lib/env";
import { getSiteSettings } from "@/lib/content/settings";
import { getIndexedArticles, getIndexedCategories, getIndexedPages } from "@/lib/seo/data";
import { crawlerFileResponse, renderLlmsTxt, type LlmsLink } from "@/lib/seo/render";

// Read from the CMS on request, like the sitemaps.
export const dynamic = "force-dynamic";

/** Newest stories listed here; the sitemap index lists all of them. */
const ARTICLE_LIMIT = 100;

/** Legal pages go under "Optional", the section llms.txt readers may skip when short on context. */
const LEGAL = /privacy|terms|cookie|disclaimer|policy/;

/**
 * /llms.txt: a Markdown guide to the site for AI assistants and LLM crawlers (https://llmstxt.org).
 * Built from the CMS, listing only addresses that search engines may index.
 */
export async function GET() {
  const [site, articles, pages, categories] = await Promise.all([
    getSiteSettings(),
    getIndexedArticles(ARTICLE_LIMIT),
    getIndexedPages(),
    getIndexedCategories(),
  ]);
  const sitemapUrl = `${env.SITE_URL}/sitemap_index.xml`;
  const toLink = (p: { title: string; url: string; summary: string | null }): LlmsLink => ({ title: p.title, url: p.url, note: p.summary });
  const sitePages = pages.filter((p) => p.kind === "page");

  const body = renderLlmsTxt({
    name: site.name,
    summary: site.tagline,
    details: [
      "The celebrity tools look up birth dates and net worth estimates in the API Ninjas celebrity database. Net worth figures are estimates, not confirmed wealth.",
      `This file lists the ${ARTICLE_LIMIT} newest articles at most. The sitemap index lists every public page: ${sitemapUrl}`,
      site.contactEmail ? `Contact: ${site.contactEmail}` : "",
    ],
    sections: [
      { heading: "Tools", links: pages.filter((p) => p.kind === "tool").map(toLink) },
      {
        heading: "Categories",
        links: categories.map((c) => ({
          title: c.name,
          url: c.url,
          note: [c.summary, `${c.count} ${c.count === 1 ? "story" : "stories"}`].filter(Boolean).join(" · "),
        })),
      },
      { heading: "Latest articles", links: articles.map(toLink) },
      { heading: "About", links: sitePages.filter((p) => !LEGAL.test(p.path)).map(toLink) },
      {
        heading: "Optional",
        links: [
          ...sitePages.filter((p) => LEGAL.test(p.path)).map(toLink),
          { title: "Sitemap index", url: sitemapUrl, note: "Every public article, page and category" },
        ],
      },
    ],
  });
  return crawlerFileResponse(body, "text/plain; charset=utf-8");
}

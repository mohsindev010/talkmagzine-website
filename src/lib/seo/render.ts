/**
 * Text builders for the crawler files: the XML sitemaps and llms.txt.
 * Pure functions with no database access, so they can be unit tested.
 */

export type UrlEntry = { loc: string; lastmod?: Date | null; images?: string[] };
export type SitemapRef = { loc: string; lastmod?: Date | null };

export function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!);
}

const lastmodTag = (d?: Date | null) => (d && !Number.isNaN(d.getTime()) ? `<lastmod>${d.toISOString()}</lastmod>` : "");

/** A <urlset> sitemap. The image namespace is only declared when an entry has images. */
export function renderUrlset(entries: UrlEntry[]): string {
  const withImages = entries.some((e) => e.images?.length);
  const ns = 'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"' + (withImages ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : "");
  const urls = entries.map((e) => {
    const images = (e.images ?? []).map((src) => `<image:image><image:loc>${escapeXml(src)}</image:loc></image:image>`).join("");
    return `  <url><loc>${escapeXml(e.loc)}</loc>${lastmodTag(e.lastmod)}${images}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset ${ns}>\n${urls.join("\n")}${urls.length ? "\n" : ""}</urlset>\n`;
}

/** A <sitemapindex> listing child sitemaps. */
export function renderSitemapIndex(refs: SitemapRef[]): string {
  const items = refs.map((r) => `  <sitemap><loc>${escapeXml(r.loc)}</loc>${lastmodTag(r.lastmod)}</sitemap>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items.join("\n")}${items.length ? "\n" : ""}</sitemapindex>\n`;
}

/** The newest of several dates; null when none is set. */
export function latest(dates: (Date | null | undefined)[]): Date | null {
  let out: Date | null = null;
  for (const d of dates) if (d && !Number.isNaN(d.getTime()) && (!out || d > out)) out = d;
  return out;
}

export type LlmsLink = { title: string; url: string; note?: string | null };
export type LlmsSection = { heading: string; links: LlmsLink[] };
export type LlmsDoc = { name: string; summary: string; details: string[]; sections: LlmsSection[] };

/** One line, no Markdown that would break a list item. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const linkText = (s: string) => oneLine(s).replace(/([\\[\]])/g, "\\$1");

/**
 * llms.txt in the format proposed at https://llmstxt.org: an H1 with the site name,
 * a blockquote summary, free text, then H2 sections of "- [title](url): note" links.
 * Empty sections are left out.
 */
export function renderLlmsTxt(doc: LlmsDoc): string {
  const parts = [`# ${oneLine(doc.name)}`, `> ${oneLine(doc.summary)}`, ...doc.details.map(oneLine).filter(Boolean)];
  for (const section of doc.sections) {
    if (!section.links.length) continue;
    const lines = section.links.map((l) => {
      const note = l.note ? oneLine(l.note) : "";
      return `- [${linkText(l.title)}](${l.url})${note ? `: ${note}` : ""}`;
    });
    parts.push(`## ${oneLine(section.heading)}\n\n${lines.join("\n")}`);
  }
  return parts.join("\n\n") + "\n";
}

/**
 * Crawler files are rebuilt from the CMS on request. The CDN keeps a copy for ten minutes so
 * bots polling them don't hit the database each time. They are not pages, so search engines
 * should not list them in results.
 */
export function crawlerFileResponse(body: string, contentType: string): Response {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "public, max-age=0, s-maxage=600, stale-while-revalidate=3600",
      "X-Robots-Tag": "noindex, follow",
    },
  });
}

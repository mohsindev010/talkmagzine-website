import { describe, expect, it } from "vitest";
import { escapeXml, latest, renderLlmsTxt, renderSitemapIndex, renderUrlset } from "../src/lib/seo/render";

describe("renderUrlset", () => {
  it("lists URLs with lastmod and escapes XML", () => {
    const xml = renderUrlset([{ loc: "https://example.com/a-b/?x=1&y=2", lastmod: new Date("2026-12-18T06:21:00Z") }]);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(xml).toContain("<loc>https://example.com/a-b/?x=1&amp;y=2</loc><lastmod>2026-12-18T06:21:00.000Z</lastmod>");
    expect(xml).not.toContain("xmlns:image");
  });
  it("declares the image namespace only when an entry has images", () => {
    const xml = renderUrlset([{ loc: "https://example.com/s/", images: ["https://example.com/i.jpg"] }, { loc: "https://example.com/t/" }]);
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml).toContain("<image:image><image:loc>https://example.com/i.jpg</image:loc></image:image>");
    expect(xml).toContain("<url><loc>https://example.com/t/</loc></url>");
  });
  it("leaves out missing or invalid dates and renders an empty set", () => {
    expect(renderUrlset([{ loc: "https://example.com/", lastmod: new Date("nope") }])).not.toContain("lastmod");
    expect(renderUrlset([])).toMatch(/<urlset [^>]+>\n<\/urlset>\n$/);
  });
});

describe("renderSitemapIndex", () => {
  it("lists child sitemaps", () => {
    const xml = renderSitemapIndex([{ loc: "https://example.com/post-sitemap.xml", lastmod: new Date("2026-12-17T00:00:00Z") }, { loc: "https://example.com/page-sitemap.xml" }]);
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain("<sitemap><loc>https://example.com/post-sitemap.xml</loc><lastmod>2026-12-17T00:00:00.000Z</lastmod></sitemap>");
    expect(xml).toContain("<sitemap><loc>https://example.com/page-sitemap.xml</loc></sitemap>");
  });
});

describe("escapeXml", () => {
  it("escapes the five XML special characters", () => {
    expect(escapeXml(`<a href="x">Tom & Jerry's</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&apos;s&lt;/a&gt;");
  });
});

describe("latest", () => {
  it("returns the newest valid date or null", () => {
    expect(latest([null, new Date("2026-01-01"), undefined, new Date("2026-03-01")])?.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(latest([null, new Date("bad")])).toBeNull();
  });
});

describe("renderLlmsTxt", () => {
  const txt = renderLlmsTxt({
    name: "Site",
    summary: "What it is.\nTwo lines.",
    details: ["Some detail.", ""],
    sections: [
      { heading: "Articles", links: [{ title: "A [bracketed] title", url: "https://example.com/a/", note: "Summary\nhere" }, { title: "No note", url: "https://example.com/b/" }] },
      { heading: "Empty", links: [] },
    ],
  });
  it("follows the llms.txt layout", () => {
    expect(txt).toBe(
      "# Site\n\n> What it is. Two lines.\n\nSome detail.\n\n## Articles\n\n" +
        "- [A \\[bracketed\\] title](https://example.com/a/): Summary here\n- [No note](https://example.com/b/)\n",
    );
  });
  it("leaves out empty sections", () => {
    expect(txt).not.toContain("## Empty");
  });
});

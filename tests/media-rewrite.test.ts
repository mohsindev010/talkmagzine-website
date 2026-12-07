import { describe, expect, it } from "vitest";
import { listImageSources, rewriteImageSources } from "../src/lib/content/media-rewrite";
import { cleanFileName, localPathFor } from "../scripts/lib/media-files";

describe("rewriteImageSources", () => {
  const map = new Map([["https://example.com/a.jpg?key=1&x=2", "/media/2026/03/a.jpg"]]);
  const lookup = (src: string) => map.get(src);

  it("points known images at the local copy and keeps the original address", () => {
    const r = rewriteImageSources('<p><img src="https://example.com/a.jpg?key=1&amp;x=2" alt="A" /></p>', lookup);
    expect(r.replaced).toBe(1);
    expect(r.html).toBe('<p><img data-legacy-src="https://example.com/a.jpg?key=1&amp;x=2" src="/media/2026/03/a.jpg" alt="A" /></p>');
  });

  it("leaves unknown images alone and reports them", () => {
    const html = '<img src="https://other.example/b.png" />';
    const r = rewriteImageSources(html, lookup);
    expect(r.html).toBe(html);
    expect(r.unresolved).toEqual(["https://other.example/b.png"]);
  });

  it("is idempotent", () => {
    const once = rewriteImageSources('<img src="https://example.com/a.jpg?key=1&amp;x=2" />', lookup).html;
    const twice = rewriteImageSources(once, lookup);
    expect(twice.replaced).toBe(0);
    expect(twice.html).toBe(once);
    expect(listImageSources(once)).toEqual(["/media/2026/03/a.jpg"]);
  });
});

describe("moving local images", () => {
  it("rewrites local addresses only when asked, keeping the original source", () => {
    const html = '<img data-legacy-src="https://example.com/a.jpg" src="/media/2026/03/a.jpg" />';
    const moved = (src: string) => (src === "/media/2026/03/a.jpg" ? "/media/blog/story/a.jpg" : undefined);
    expect(rewriteImageSources(html, moved).replaced).toBe(0);
    expect(rewriteImageSources(html, moved, { includeLocal: true }).html).toBe(
      '<img data-legacy-src="https://example.com/a.jpg" src="/media/blog/story/a.jpg" />',
    );
  });
});

describe("media paths", () => {
  it("mirrors WordPress year/month folders", () => {
    expect(localPathFor("https://talktrendmagazine.com/wp-content/uploads/2026/03/Amy-Sherrill.jpg", "x")).toEqual({ rel: "media/2026/03/Amy-Sherrill.jpg" });
  });

  it("cleans odd filenames and falls back when nothing is left", () => {
    const BOM = String.fromCharCode(0xfeff); // the hidden character WordPress left in one filename
    const EN_DASH = String.fromCharCode(0x2013);
    expect(cleanFileName(`${BOM}Zryly.com-Cybersecurity`, "x")).toBe("Zryly.com-Cybersecurity");
    expect(cleanFileName(`30.6df496${EN_DASH}j261x5`, "x")).toBe("30.6df496-j261x5");
    expect(cleanFileName("🌟", "media-85")).toBe("media-85");
  });

  it("rejects traversal and non-image files", () => {
    expect(localPathFor("https://x.com/wp-content/uploads/../secret/a.jpg", "x")).toHaveProperty("error");
    expect(localPathFor("https://x.com/wp-content/uploads/2026/03/a.php", "x")).toHaveProperty("error");
    expect(localPathFor("https://x.com/images/a.jpg", "x")).toHaveProperty("error");
  });
});

import { describe, expect, it } from "vitest";
import { addHeadingIds } from "../src/lib/content/html";

describe("addHeadingIds", () => {
  it("builds the design's section anchors and outline", () => {
    const r = addHeadingIds("<h2>An Unforgettable End: What Happened to Oprah Winfrey’s Half Sister?</h2><h3>A Tragic Infancy</h3>", { prefix: "section-" });
    expect(r.html).toBe(
      '<h2 id="section-an-unforgettable-end-what-happened-to-oprah-winfrey-s-half-sister">An Unforgettable End: What Happened to Oprah Winfrey’s Half Sister?</h2><h3 id="section-a-tragic-infancy">A Tragic Infancy</h3>',
    );
    expect(r.outline.map((h) => h.level)).toEqual([2, 3]);
  });

  it("keeps existing ids, trims non-breaking spaces and de-duplicates repeats", () => {
    const r = addHeadingIds('<h2 id="faq">FAQ</h2><h2>In Mourning&nbsp;</h2><h2>In Mourning</h2>', { prefix: "section-" });
    expect(r.outline.map((h) => h.id)).toEqual(["faq", "section-in-mourning", "section-in-mourning-2"]);
    expect(r.outline[1].text).toBe("In Mourning");
  });

  it("drops empty headings", () => {
    const r = addHeadingIds("<p>a</p><h2>&nbsp;</h2><h3> <br></h3><p>b</p>", { prefix: "section-" });
    expect(r.html).toBe("<p>a</p><p>b</p>");
    expect(r.outline).toEqual([]);
  });
});

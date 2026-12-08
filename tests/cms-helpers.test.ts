import { describe, expect, it } from "vitest";
import { faqJsonLd, faqsToText, parseFaqText } from "../src/lib/cms/faq";
import { checkJsonLd } from "../src/lib/cms/jsonld";
import { fromZonedInput, toZonedInput } from "../src/lib/cms/zoned";
import { safeNext as safeNextForTest } from "../src/lib/cms/session";

describe("parseFaqText", () => {
  it("reads question/answer pairs separated by blank lines", () => {
    const r = parseFaqText("What is it?\nA magazine.\n\nWho writes it?\nOur editors.\nAnd guests.");
    expect(r.problems).toEqual([]);
    expect(r.faqs).toEqual([
      { q: "What is it?", a: "A magazine." },
      { q: "Who writes it?", a: "Our editors. And guests." },
    ]);
  });
  it("strips Q:/A: prefixes, numbering and Windows line endings", () => {
    const r = parseFaqText("1. Q: How old?\r\nA: 40 years.\r\n\r\n\r\nQuestion: Where?\r\nAnswer: Here.");
    expect(r.faqs).toEqual([
      { q: "How old?", a: "40 years." },
      { q: "Where?", a: "Here." },
    ]);
  });
  it("reports a question with no answer", () => {
    const r = parseFaqText("Lonely question?\n\nOk?\nYes.");
    expect(r.faqs).toHaveLength(1);
    expect(r.problems[0]).toContain("no answer");
  });
  it("round-trips through text", () => {
    const faqs = [{ q: "A?", a: "B." }, { q: "C?", a: "D." }];
    expect(parseFaqText(faqsToText(faqs)).faqs).toEqual(faqs);
  });
  it("builds FAQPage JSON-LD, or nothing when empty", () => {
    expect(faqJsonLd([])).toBeNull();
    expect(faqJsonLd([{ q: "A?", a: "B." }])).toMatchObject({ "@type": "FAQPage", mainEntity: [{ name: "A?", acceptedAnswer: { text: "B." } }] });
  });
});

describe("checkJsonLd", () => {
  it("accepts empty input as no schema", () => expect(checkJsonLd("  ")).toEqual({ ok: true, value: null }));
  it("accepts an object, an array and a pasted script tag", () => {
    expect(checkJsonLd('{"@type":"HowTo"}')).toEqual({ ok: true, value: [{ "@type": "HowTo" }] });
    expect(checkJsonLd('[{"@type":"A"},{"@graph":[]}]').ok).toBe(true);
    expect(checkJsonLd('<script type="application/ld+json">{"@type":"A"}</script>').ok).toBe(true);
  });
  it("rejects bad JSON, non-objects and missing @type", () => {
    expect(checkJsonLd("{oops}").ok).toBe(false);
    expect(checkJsonLd("[1]").ok).toBe(false);
    expect(checkJsonLd('{"name":"x"}')).toMatchObject({ ok: false, error: expect.stringContaining("@type") });
  });
});

describe("zoned datetime inputs", () => {
  it("round-trips Asia/Karachi (UTC+5)", () => {
    const d = fromZonedInput("2026-12-08T09:30", "Asia/Karachi")!;
    expect(d.toISOString()).toBe("2026-12-08T04:30:00.000Z");
    expect(toZonedInput(d, "Asia/Karachi")).toBe("2026-12-08T09:30");
  });
  it("handles a DST zone", () => {
    expect(fromZonedInput("2026-07-01T12:00", "America/New_York")!.toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(fromZonedInput("2026-01-01T12:00", "America/New_York")!.toISOString()).toBe("2026-01-01T17:00:00.000Z");
  });
  it("rejects malformed input", () => expect(fromZonedInput("tomorrow", "UTC")).toBeNull());
});

describe("post-login destination", () => {
  it("only allows CMS addresses", () => {
    expect(safeNextForTest("/admin/articles/")).toBe("/admin/articles/");
    expect(safeNextForTest("https://evil.test/")).toBe("/admin/");
    expect(safeNextForTest("//evil.test/admin/")).toBe("/admin/");
    expect(safeNextForTest("/admin/login/")).toBe("/admin/");
    expect(safeNextForTest(null)).toBe("/admin/");
  });
});

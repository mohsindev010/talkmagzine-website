import { describe, expect, it } from "vitest";
import { FIVE_LETTER_WORDS, WORD_COUNT } from "../src/lib/tools/five-letter-words";
import { findWords, parseWordQuery } from "../src/lib/tools/words";

const LIST = ["crane", "horse", "trend", "tread", "treed", "eerie", "zebra"].sort().join("");
const q = (pattern = "", include = "", exclude = "") => ({ pattern, include, exclude });
const words = (r: ReturnType<typeof findWords>) => (r.ok ? r.words : r.error);

describe("word finder", () => {
  it("matches fixed positions with _ ? . * as unknowns", () => {
    expect(words(findWords(LIST, q("TR__D")))).toEqual(["tread", "treed", "trend"]);
    expect(words(findWords(LIST, q("tr?.d")))).toEqual(["tread", "treed", "trend"]);
    expect(words(findWords(LIST, q("h")))).toEqual(["horse"]); // short pattern is padded
  });
  it("requires contained letters, counting repeats", () => {
    expect(words(findWords(LIST, q("", "e e")))).toEqual(["eerie", "treed"]);
    expect(words(findWords(LIST, q("tr__d", "n")))).toEqual(["trend"]);
  });
  it("rules out excluded letters", () => {
    expect(words(findWords(LIST, q("tr__d", "", "a, n")))).toEqual(["treed"]);
  });
  it("rejects bad or conflicting input", () => {
    expect(parseWordQuery(q("TRENDS")).ok).toBe(false);
    expect(parseWordQuery(q("TR3ND")).ok).toBe(false);
    expect(parseWordQuery(q("", "", "")).ok).toBe(false);
    expect(parseWordQuery(q("tr__d", "", "t")).ok).toBe(false);
  });
  it("ships the full ENABLE list of five-letter words", () => {
    expect(FIVE_LETTER_WORDS.length).toBe(WORD_COUNT * 5);
    expect(WORD_COUNT).toBeGreaterThan(8000);
    const r = findWords(FIVE_LETTER_WORDS, q("hor_e"));
    expect(r.ok && r.words).toContain("horse");
  });
});

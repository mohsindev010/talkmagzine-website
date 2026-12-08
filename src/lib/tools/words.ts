/**
 * The Word Finder's matching rules. Pure, so it runs in the browser and in tests.
 *
 * - pattern: up to five characters; letters are fixed positions, and "_", "?", "." or
 *   "*" mean any letter. A shorter pattern is padded with unknowns; empty means all unknown.
 * - contains: letters the word must include anywhere. A letter typed twice ("E E")
 *   must appear at least twice.
 * - excludes: letters the word must not include.
 */
export type WordQuery = { pattern: string; include: string; exclude: string };
export type WordSearch =
  | { ok: true; words: string[]; pattern: string; include: string[]; exclude: string[] }
  | { ok: false; error: string };

const letters = (s: string) => [...s.toLowerCase()].filter((c) => c >= "a" && c <= "z");

export function parseWordQuery(q: WordQuery): { ok: true; slots: (string | null)[]; include: string[]; exclude: string[] } | { ok: false; error: string } {
  const raw = q.pattern.trim().toLowerCase().replace(/\s+/g, "");
  if (raw.length > 5) return { ok: false, error: "The pattern can be at most five characters." };
  if ([...raw].some((c) => !(c >= "a" && c <= "z") && !"_?.*".includes(c)))
    return { ok: false, error: "Use letters for known positions and _ for unknown ones, e.g. TR__D." };
  const slots = [...raw.padEnd(5, "_")].map((c) => (c >= "a" && c <= "z" ? c : null));
  const include = letters(q.include);
  const exclude = [...new Set(letters(q.exclude))];
  if (include.length > 5) return { ok: false, error: "A five-letter word can contain at most five known letters." };
  const known = new Set([...include, ...slots.filter((c): c is string => !!c)]);
  const clash = exclude.filter((c) => known.has(c));
  if (clash.length) return { ok: false, error: `“${clash.join(", ").toUpperCase()}” is both required and excluded. Remove it from one of the boxes.` };
  if (!slots.some(Boolean) && !include.length && !exclude.length) return { ok: false, error: "Enter at least one known letter, a letter it contains, or a letter to rule out." };
  return { ok: true, slots, include, exclude };
}

/** Matches against the packed list (5-letter blocks with no separators). */
export function findWords(packed: string, q: WordQuery): WordSearch {
  const p = parseWordQuery(q);
  if (!p.ok) return p;
  const need = new Map<string, number>();
  for (const c of p.include) need.set(c, (need.get(c) ?? 0) + 1);
  const banned = new Set(p.exclude);
  const words: string[] = [];
  outer: for (let i = 0; i + 5 <= packed.length; i += 5) {
    const w = packed.slice(i, i + 5);
    for (let j = 0; j < 5; j++) {
      const s = p.slots[j];
      if ((s && w[j] !== s) || banned.has(w[j])) continue outer;
    }
    for (const [c, n] of need) if (w.split(c).length - 1 < n) continue outer;
    words.push(w);
  }
  return { ok: true, words, pattern: p.slots.map((c) => c ?? "_").join(""), include: p.include, exclude: p.exclude };
}

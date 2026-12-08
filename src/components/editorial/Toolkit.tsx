"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { calculateAge, todayIn, formatCalendarDate, parseDate } from "@/lib/tools/age";
import { formatMoneyFull, netWorth } from "@/lib/tools/money";

export type ToolId = "words" | "age" | "worth";
type Result = { tone: "ok" | "error"; text: string; detail?: string; link?: { href: string; label: string }; words?: string[] };

const MAX_WORDS_SHOWN = 150;

const CHOICES: { id: ToolId; mark: string; markClass?: string; title: string; sub: string }[] = [
  { id: "words", mark: "Aa", title: "Word Finder", sub: "Five-letter puzzle helper" },
  { id: "age", mark: "", markClass: "tool-calendar", title: "Age Calculator", sub: "Age and next birthday" },
  { id: "worth", mark: "±", title: "Net Worth Calculator", sub: "Assets minus liabilities" },
];

const AGE_ERRORS = {
  "invalid-birth": "Enter a real date of birth.",
  "invalid-reference": "Enter a real “As of” date, or leave it blank.",
  "birth-after-reference": "The date of birth is after the “As of” date.",
} as const;

const plural = (n: number, word: string) => `${n.toLocaleString("en-US")} ${word}${n === 1 ? "" : "s"}`;

/**
 * The toolkit from the homepage, also used on the tool pages with one tool already open.
 * All calculations run in the browser; nothing is sent anywhere.
 */
export function Toolkit({ timeZone, initialOpen = null }: { timeZone: string; initialOpen?: ToolId | null }) {
  const [open, setOpen] = useState<ToolId | null>(initialOpen);
  const [results, setResults] = useState<Partial<Record<ToolId, Result>>>({});
  const show = (id: ToolId, r: Result) => setResults((prev) => ({ ...prev, [id]: r }));

  async function onWords(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    // The 8,600-word list (ENABLE, public domain) loads only when someone searches.
    const [{ findWords }, { FIVE_LETTER_WORDS }] = await Promise.all([import("@/lib/tools/words"), import("@/lib/tools/five-letter-words")]);
    const r = findWords(FIVE_LETTER_WORDS, {
      pattern: String(data.get("pattern") ?? ""),
      include: String(data.get("include") ?? ""),
      exclude: String(data.get("exclude") ?? ""),
    });
    if (!r.ok) return show("words", { tone: "error", text: r.error });
    if (!r.words.length)
      return show("words", { tone: "error", text: "No five-letter words match. Check the pattern, or rule out fewer letters." });
    const shown = r.words.slice(0, MAX_WORDS_SHOWN);
    show("words", {
      tone: "ok",
      text: `${plural(r.words.length, "word")} match ${r.pattern.toUpperCase()}`,
      detail: r.words.length > shown.length ? `Showing the first ${shown.length}. Add letters to narrow it down.` : undefined,
      words: shown,
    });
  }

  function onAge(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const birth = String(data.get("birth") ?? "");
    const asOf = String(data.get("asOf") ?? "") || todayIn(timeZone);
    const r = calculateAge(birth, asOf);
    if (!r.ok) return show("age", { tone: "error", text: AGE_ERRORS[r.error] });
    const v = r.value;
    const next = parseDate(v.nextBirthday);
    show("age", {
      tone: "ok",
      text: `${plural(v.years, "year")}, ${plural(v.months, "month")}, ${plural(v.days, "day")}`,
      detail:
        v.daysUntilNextBirthday === 0
          ? "Their birthday is on this date."
          : `Next birthday: ${next ? formatCalendarDate(next) : v.nextBirthday}, in ${plural(v.daysUntilNextBirthday, "day")}.`,
    });
  }

  function onWorth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const currency = String(data.get("currency") ?? "USD");
    const value = netWorth(Number(data.get("assets")), Number(data.get("liabilities")), currency);
    if (!value) return show("worth", { tone: "error", text: "Enter totals of zero or more for assets and liabilities." });
    show("worth", {
      tone: "ok",
      text: `Net worth: ${formatMoneyFull(value)}`,
      detail: value.amount < 0 ? "Liabilities are greater than assets." : undefined,
    });
  }

  const output = (id: ToolId) => {
    const r = results[id];
    if (!r) return <div aria-live="polite" />;
    return (
      <div className="tool-result" aria-live="polite" role={r.tone === "error" ? "alert" : undefined}>
        <p>{r.text}</p>
        {r.detail && <p className="tool-result-detail">{r.detail}</p>}
        {r.words && (
          <ul className="word-results" aria-label="Matching words">
            {r.words.map((w) => (
              <li key={w}>{w.toUpperCase()}</li>
            ))}
          </ul>
        )}
        {r.link && (
          <Link className="button button-outline" href={r.link.href}>
            {r.link.label}
          </Link>
        )}
      </div>
    );
  };

  return (
    <section className="tools-section" id="tools" aria-labelledby="tools-heading">
      <div className="shell toolkit">
        <div className="toolkit-navigation">
          <h2 id="tools-heading">Tools</h2>
          <div className="tool-choices" role="group" aria-label="Choose a tool">
            {CHOICES.map((c) => (
              <button
                key={c.id}
                className="tool-choice"
                type="button"
                aria-expanded={open === c.id}
                aria-controls={`tool-${c.id}`}
                onClick={() => setOpen((o) => (o === c.id ? null : c.id))}
              >
                <span className={`tool-mark${c.markClass ? ` ${c.markClass}` : ""}`} aria-hidden="true">
                  {c.mark}
                </span>
                <span>
                  <strong>{c.title}</strong>
                  <small>{c.sub}</small>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="tool-panels" hidden={!open}>
          <div className="tool-panel" id="tool-words" role="region" aria-labelledby="heading-words" hidden={open !== "words"}>
            <div className="tool-heading">
              <h3 id="heading-words">Five-Letter Word Finder</h3>
              <p>Use underscores for unknown letters, then add any letters you know or want to rule out.</p>
            </div>
            <form className="tool-form" onSubmit={onWords}>
              <div className="field word-pattern">
                <label htmlFor="word-pattern">Word pattern</label>
                <input id="word-pattern" maxLength={5} placeholder="TR__D" spellCheck={false} autoComplete="off" name="pattern" />
              </div>
              <div className="field">
                <label htmlFor="word-include">Contains</label>
                <input id="word-include" maxLength={20} placeholder="e.g. R" spellCheck={false} autoComplete="off" name="include" />
              </div>
              <div className="field">
                <label htmlFor="word-exclude">Excludes</label>
                <input id="word-exclude" maxLength={40} placeholder="e.g. S A" spellCheck={false} autoComplete="off" name="exclude" />
              </div>
              <button className="button button-dark tool-submit" type="submit">
                Find words
              </button>
            </form>
            {output("words")}
          </div>

          <div className="tool-panel" id="tool-age" role="region" aria-labelledby="heading-age" hidden={open !== "age"}>
            <div className="tool-heading">
              <h3 id="heading-age">Age Calculator</h3>
              <p>Find someone’s age and the number of days until their next birthday.</p>
            </div>
            <form className="tool-form" onSubmit={onAge}>
              <div className="field field-wide">
                <label htmlFor="birth-date">Date of birth</label>
                <input id="birth-date" type="date" max="9999-12-31" required name="birth" />
              </div>
              <div className="field">
                <label htmlFor="as-of-date">
                  As of <span>optional</span>
                </label>
                <input id="as-of-date" type="date" max="9999-12-31" aria-describedby="as-of-help" name="asOf" />
              </div>
              <button className="button button-dark tool-submit" type="submit">
                Calculate age
              </button>
              <p className="tool-hint" id="as-of-help">
                Uses today’s date if you leave “As of” blank.
              </p>
            </form>
            {output("age")}
          </div>

          <div className="tool-panel" id="tool-worth" role="region" aria-labelledby="heading-worth" hidden={open !== "worth"}>
            <div className="tool-heading">
              <h3 id="heading-worth">Net Worth Calculator</h3>
              <p>Estimate net worth by subtracting total liabilities from total assets in the same currency.</p>
            </div>
            <form className="tool-form" onSubmit={onWorth}>
              <div className="field">
                <label htmlFor="asset-total">Total assets</label>
                <input id="asset-total" type="number" inputMode="decimal" min="0" step=".01" placeholder="0.00" required name="assets" />
              </div>
              <div className="field">
                <label htmlFor="liability-total">Total liabilities</label>
                <input id="liability-total" type="number" inputMode="decimal" min="0" step=".01" placeholder="0.00" required name="liabilities" />
              </div>
              <div className="field">
                <label htmlFor="worth-currency">Currency</label>
                <select id="worth-currency" name="currency" defaultValue="USD">
                  {["USD", "PKR", "EUR", "GBP", "INR", "CAD"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <button className="button button-dark tool-submit" type="submit">
                Calculate net worth
              </button>
            </form>
            {output("worth")}
          </div>
        </div>
      </div>
    </section>
  );
}

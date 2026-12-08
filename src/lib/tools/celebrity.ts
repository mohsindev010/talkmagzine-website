/**
 * Celebrity facts from API Ninjas (/v1/celebrity), normalised for the site.
 * Pure functions only, so they run in the browser, on the server and in tests.
 * The network call lives in celebrity-api.ts (server-only: the key never
 * reaches a browser).
 *
 * The API returns whole US dollars for net_worth (400000000 = $400M) and metres
 * for height. The old WordPress plugin treated net_worth as millions, which made
 * every star a "Billionaire" (roadmap F05); amounts here stay in whole dollars.
 */
import { calculateAge, parseDate, todayIn } from "./age";
import { formatMoneyCompact } from "./money";

/** One record as API Ninjas sends it. Every field may be missing. */
export type RawCelebrity = {
  name?: string;
  net_worth?: number;
  gender?: string;
  nationality?: string;
  occupation?: string[];
  height?: number;
  birthday?: string;
  age?: number;
  is_alive?: boolean;
  death?: string;
};

export type Celebrity = {
  name: string;
  /** Whole US dollars, or null when unknown. */
  netWorthUsd: number | null;
  netWorthText: string | null;
  /** The old plugin's wealth bands, applied to the real amount. */
  wealthTier: string | null;
  gender: string | null;
  nationality: string | null;
  occupations: string[];
  heightCm: number | null;
  /** e.g. "5 ft 10 in (178 cm)" */
  heightText: string | null;
  birthday: string | null; // YYYY-MM-DD
  death: string | null; // YYYY-MM-DD
  isAlive: boolean;
  /** Age today, or age at death. */
  age: number | null;
  generation: string | null;
};

function titleCase(s: string): string {
  return s
    .trim()
    .replace(/\s+/g, " ")
    .replace(/(^|[\s\-'.])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** "basketball_player" → "Basketball player" */
export function humanizeOccupation(s: string): string {
  const t = s.replace(/[_-]+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Metres → "5 ft 10 in (178 cm)". */
export function formatHeight(metres: number | null | undefined): { cm: number; text: string } | null {
  if (!metres || !Number.isFinite(metres) || metres < 0.5 || metres > 2.8) return null;
  const cm = Math.round(metres * 100);
  let feet = Math.floor(metres / 0.3048);
  let inches = Math.round((metres - feet * 0.3048) / 0.0254);
  if (inches === 12) {
    feet += 1;
    inches = 0;
  }
  return { cm, text: `${feet} ft ${inches} in (${cm} cm)` };
}

/** "us" → "United States". Falls back to the code itself. */
export function countryName(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return titleCase(code);
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c;
  } catch {
    return c;
  }
}

/** The bands the old net worth tool used, in millions of dollars. */
export function wealthTier(usd: number | null): string | null {
  if (usd === null || usd <= 0) return null;
  const m = usd / 1e6;
  if (m >= 1000) return "Billionaire";
  if (m >= 500) return "Ultra High Net Worth";
  if (m >= 100) return "Very High Net Worth";
  if (m >= 50) return "High Net Worth";
  if (m >= 10) return "Wealthy";
  return "Comfortable";
}

/** The generation bands the old age tool used, by birth year. */
export function generationOf(birthYear: number): string {
  if (birthYear >= 1997) return "Gen Z";
  if (birthYear >= 1981) return "Millennial";
  if (birthYear >= 1965) return "Gen X";
  if (birthYear >= 1946) return "Baby Boomer";
  return "Silent Gen";
}

export function normalizeCelebrity(raw: RawCelebrity, today: string = todayIn()): Celebrity | null {
  if (!raw?.name?.trim()) return null;
  const birthday = raw.birthday && parseDate(raw.birthday) ? raw.birthday : null;
  const death = raw.death && parseDate(raw.death) ? raw.death : null;
  const isAlive = raw.is_alive !== false && !death;
  const until = !isAlive && death ? death : today;
  const ageCalc = birthday ? calculateAge(birthday, until, { leapDay: "feb28" }) : null;
  const height = formatHeight(raw.height);
  const usd = typeof raw.net_worth === "number" && Number.isFinite(raw.net_worth) && raw.net_worth > 0 ? Math.round(raw.net_worth) : null;
  return {
    name: titleCase(raw.name),
    netWorthUsd: usd,
    netWorthText: usd === null ? null : formatMoneyCompact({ amount: usd, currency: "USD" }),
    wealthTier: wealthTier(usd),
    gender: raw.gender ? humanizeOccupation(raw.gender) : null,
    nationality: countryName(raw.nationality),
    occupations: (raw.occupation ?? []).map(humanizeOccupation).filter(Boolean),
    heightCm: height?.cm ?? null,
    heightText: height?.text ?? null,
    birthday,
    death,
    isAlive,
    age: ageCalc?.ok ? ageCalc.value.years : typeof raw.age === "number" ? raw.age : null,
    generation: birthday ? generationOf(Number(birthday.slice(0, 4))) : null,
  };
}

/**
 * Words visitors add around a name ("taylor swift height", "how tall is drake?").
 * Stripping them leaves the name to look up.
 */
const DETAIL_WORDS = [
  "full body measurements", "body measurements", "measurements", "measurement", "body size", "body stats", "body",
  "shoe size", "feet size", "foot size", "dress size", "size",
  "how tall is", "how tall", "how old is", "how old", "how rich is", "how much is", "worth",
  "net worth", "networth", "height", "weight", "tall", "age", "old", "birthday", "born", "date of birth", "dob",
  "bio", "biography", "wiki", "wikipedia", "facts", "profile", "details", "detail", "nationality", "occupation",
  "what is", "who is", "is", "the", "of", "and", "in", "feet", "ft", "cm",
];

export function nameFromQuery(query: string): string | null {
  let q = ` ${query.toLowerCase().replace(/[’`]/g, "'").replace(/'s\b/g, "").replace(/[?!,:;"()[\]{}]/g, " ")} `;
  for (const w of [...DETAIL_WORDS].sort((a, b) => b.length - a.length)) {
    q = q.replace(new RegExp(`\\s${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s)`, "g"), " ");
  }
  const name = q.replace(/\s+/g, " ").trim();
  if (name.length < 3 || name.length > 60) return null;
  if (!/^[\p{L}][\p{L}\s.'-]*$/u.test(name)) return null;
  // A celebrity name has at least one letter group of 2+ letters, and at most four words
  // (longer queries are topics, and would only spend API quota).
  if (!/\p{L}{2,}/u.test(name) || name.split(" ").length > 4) return null;
  return name;
}

/** Best match first: exact name, then names that start with the query, then the rest. */
export function rankMatches(name: string, people: Celebrity[]): Celebrity[] {
  const q = name.trim().toLowerCase();
  const score = (c: Celebrity) => {
    const n = c.name.toLowerCase();
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
  };
  return [...people].sort((a, b) => score(a) - score(b));
}

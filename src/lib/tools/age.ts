/**
 * Date-only age arithmetic. Inputs are calendar dates ("YYYY-MM-DD"), never
 * timestamps, so a result cannot shift with the visitor's timezone (roadmap F06).
 *
 * Leap-day convention (product decision, not a legal rule): by default someone
 * born on 29 February marks their birthday on 1 March in non-leap years, the
 * convention the approved design used for the homepage calculator. The
 * celebrity age calculator page's own copy says 28 February, so that tool
 * passes `leapDay: "feb28"`. Each tool's copy must match the option it uses.
 */
export type LeapDay = "mar1" | "feb28";
export type CalendarDate = { y: number; m: number; d: number };

export type AgeResult = {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  nextBirthday: string; // YYYY-MM-DD
  daysUntilNextBirthday: number; // 0 when the birthday is on the reference date
};

export type AgeError = "invalid-birth" | "invalid-reference" | "birth-after-reference";

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}

export function parseDate(s: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (y < 1 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function formatCalendarDate(c: CalendarDate): string {
  return `${String(c.y).padStart(4, "0")}-${String(c.m).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`;
}

/** Days since 0001-01-01 in the proleptic Gregorian calendar (pure arithmetic, no Date). */
function dayNumber({ y, m, d }: CalendarDate): number {
  const yy = y - 1;
  let n = yy * 365 + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400);
  for (let i = 1; i < m; i++) n += daysInMonth(y, i);
  return n + d - 1;
}

function compare(a: CalendarDate, b: CalendarDate): number {
  return a.y - b.y || a.m - b.m || a.d - b.d;
}

/** The birthday as observed in year `y`, applying the leap-day convention. */
export function birthdayInYear(birth: CalendarDate, y: number, leapDay: LeapDay = "mar1"): CalendarDate {
  if (birth.m === 2 && birth.d === 29 && !isLeapYear(y)) return leapDay === "feb28" ? { y, m: 2, d: 28 } : { y, m: 3, d: 1 };
  return { y, m: birth.m, d: birth.d };
}

/** Adds whole months, clamping to the month's last day (31 Jan + 1 month = 28/29 Feb). */
function addMonths(c: CalendarDate, months: number, anchorDay: number): CalendarDate {
  const total = c.y * 12 + (c.m - 1) + months;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return { y, m, d: Math.min(anchorDay, daysInMonth(y, m)) };
}

export function todayIn(timeZone?: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function calculateAge(
  birthInput: string,
  referenceInput: string,
  { leapDay = "mar1" }: { leapDay?: LeapDay } = {},
): { ok: true; value: AgeResult } | { ok: false; error: AgeError } {
  const birth = parseDate(birthInput);
  if (!birth) return { ok: false, error: "invalid-birth" };
  const ref = parseDate(referenceInput);
  if (!ref) return { ok: false, error: "invalid-reference" };
  if (compare(birth, ref) > 0) return { ok: false, error: "birth-after-reference" };

  let years = ref.y - birth.y;
  if (compare(birthdayInYear(birth, ref.y, leapDay), ref) > 0) years--;
  const lastBirthday = years === 0 ? birth : birthdayInYear(birth, birth.y + years, leapDay);

  let months = 0;
  while (months < 12 && compare(addMonths(lastBirthday, months + 1, birth.d), ref) <= 0) months++;
  const monthAnchor = addMonths(lastBirthday, months, birth.d);
  const days = dayNumber(ref) - dayNumber(monthAnchor);

  let next = birthdayInYear(birth, ref.y, leapDay);
  if (compare(next, ref) < 0) next = birthdayInYear(birth, ref.y + 1, leapDay);

  return {
    ok: true,
    value: {
      years,
      months,
      days,
      totalDays: dayNumber(ref) - dayNumber(birth),
      nextBirthday: formatCalendarDate(next),
      daysUntilNextBirthday: dayNumber(next) - dayNumber(ref),
    },
  };
}

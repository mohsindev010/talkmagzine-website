import { describe, expect, it } from "vitest";
import { calculateAge, birthdayInYear, parseDate } from "../src/lib/tools/age";
import { formatMoneyCompact, formatMoneyFull, netWorth } from "../src/lib/tools/money";

describe("calculateAge (roadmap A25)", () => {
  const age = (b: string, r: string) => {
    const res = calculateAge(b, r);
    if (!res.ok) throw new Error(res.error);
    return res.value;
  };

  it("counts a birthday that falls on the reference date", () => {
    const v = age("1990-06-15", "2026-06-15");
    expect([v.years, v.months, v.days]).toEqual([36, 0, 0]);
    expect(v.daysUntilNextBirthday).toBe(0);
  });

  it("does not count a birthday that is tomorrow", () => {
    const v = age("1990-06-15", "2026-06-14");
    expect(v.years).toBe(35);
    expect(v.daysUntilNextBirthday).toBe(1);
  });

  it("handles month-end boundaries (adding a month to the 31st lands on the last day of a shorter month)", () => {
    expect(age("2000-01-31", "2000-02-28")).toMatchObject({ years: 0, months: 0, days: 28 });
    expect(age("2000-01-31", "2000-02-29")).toMatchObject({ years: 0, months: 1, days: 0 });
    expect(age("2000-01-31", "2000-03-31").months).toBe(2);
  });

  it("applies the 1 March convention for leap-day birthdays", () => {
    expect(birthdayInYear({ y: 2000, m: 2, d: 29 }, 2023)).toEqual({ y: 2023, m: 3, d: 1 });
    expect(age("2000-02-29", "2023-02-28").years).toBe(22);
    expect(age("2000-02-29", "2023-03-01").years).toBe(23);
    expect(age("2000-02-29", "2024-02-29").years).toBe(24);
  });

  it("follows century leap-year rules", () => {
    expect(parseDate("1900-02-29")).toBeNull();
    expect(parseDate("2000-02-29")).not.toBeNull();
    expect(age("1900-01-01", "1901-01-01").totalDays).toBe(365);
    expect(age("2000-01-01", "2001-01-01").totalDays).toBe(366);
  });

  it("rejects invalid dates and births after the reference date", () => {
    expect(calculateAge("2026-02-30", "2026-03-01")).toEqual({ ok: false, error: "invalid-birth" });
    expect(calculateAge("2026-01-01", "nope")).toEqual({ ok: false, error: "invalid-reference" });
    expect(calculateAge("2026-05-02", "2026-05-01")).toEqual({ ok: false, error: "birth-after-reference" });
  });

  it("counts total days", () => {
    expect(age("2026-01-01", "2026-12-31").totalDays).toBe(364);
  });
});

describe("money formatting (roadmap F05 / A28)", () => {
  it("formats full-unit amounts once", () => {
    expect(formatMoneyCompact({ amount: 165000000, currency: "USD" })).toBe("$165.0M");
    expect(formatMoneyCompact({ amount: 1_200_000_000, currency: "USD" })).toBe("$1.2B");
    expect(formatMoneyCompact({ amount: 950_000, currency: "USD" })).toBe("$950K");
    expect(formatMoneyCompact({ amount: 999, currency: "USD" })).toBe("$999");
  });

  it("keeps zero distinct from unknown", () => {
    expect(formatMoneyCompact({ amount: 0, currency: "USD" })).toBe("$0");
    expect(formatMoneyCompact(null)).toBe("Unavailable");
  });

  it("shows negative values and keeps the source currency", () => {
    expect(formatMoneyCompact({ amount: -2_500_000, currency: "GBP" })).toBe("-£2.5M");
    expect(formatMoneyCompact({ amount: 3_000_000, currency: "PKR" })).toMatch(/^(Rs|PKR )3\.0M$/);
  });

  it("calculates manual net worth without converting currency", () => {
    expect(netWorth(1500.25, 250, "EUR")).toEqual({ amount: 1250.25, currency: "EUR" });
    expect(netWorth(100, 400, "USD")).toEqual({ amount: -300, currency: "USD" });
    expect(netWorth(-1, 0, "USD")).toBeNull();
    expect(formatMoneyFull({ amount: -300, currency: "USD" })).toBe("-$300.00");
  });
});

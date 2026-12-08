import { describe, expect, it } from "vitest";
import { calculateAge, birthdayInYear } from "../src/lib/tools/age";
import { formatHeight, nameFromQuery, normalizeCelebrity, rankMatches, wealthTier } from "../src/lib/tools/celebrity";

describe("nameFromQuery", () => {
  it("strips the detail words visitors add around a name", () => {
    expect(nameFromQuery("taylor swift height")).toBe("taylor swift");
    expect(nameFromQuery("How tall is Drake?")).toBe("drake");
    expect(nameFromQuery("Zendaya body measurements")).toBe("zendaya");
    expect(nameFromQuery("Selena Gomez's shoe size")).toBe("selena gomez");
    expect(nameFromQuery("michael jordan net worth")).toBe("michael jordan");
    expect(nameFromQuery("how old is beyoncé")).toBe("beyoncé");
  });
  it("keeps whole names that contain detail words as parts", () => {
    expect(nameFromQuery("Gary Oldman")).toBe("gary oldman");
  });
  it("ignores topics that are not names", () => {
    expect(nameFromQuery("5 letter words")).toBeNull();
    expect(nameFromQuery("height")).toBeNull();
    expect(nameFromQuery("why generate robots files spellmistake can ruin seo")).toBeNull();
  });
});

describe("formatHeight", () => {
  it("shows feet, inches and centimetres", () => {
    expect(formatHeight(1.78)?.text).toBe("5 ft 10 in (178 cm)");
    expect(formatHeight(1.98)?.text).toBe("6 ft 6 in (198 cm)");
    expect(formatHeight(1.83)?.text).toBe("6 ft 0 in (183 cm)");
  });
  it("rejects missing or impossible values", () => {
    expect(formatHeight(undefined)).toBeNull();
    expect(formatHeight(17.8)).toBeNull();
  });
});

describe("normalizeCelebrity", () => {
  it("keeps net worth in whole dollars (the old plugin made everyone a billionaire)", () => {
    const c = normalizeCelebrity({ name: "taylor swift", net_worth: 400000000, nationality: "us", occupation: ["singer-songwriter", "actor"], height: 1.78, birthday: "1989-12-13", is_alive: true }, "2026-12-08")!;
    expect(c.name).toBe("Taylor Swift");
    expect(c.netWorthText).toBe("$400.0M");
    expect(c.wealthTier).toBe("Very High Net Worth");
    expect(c.nationality).toBe("United States");
    expect(c.occupations).toEqual(["Singer songwriter", "Actor"]);
    expect(c.age).toBe(36);
    expect(c.generation).toBe("Millennial");
  });
  it("gives the age at death for deceased stars", () => {
    const c = normalizeCelebrity({ name: "heath ledger", birthday: "1979-04-04", is_alive: false, death: "2008-01-22" }, "2026-12-08")!;
    expect(c.isAlive).toBe(false);
    expect(c.age).toBe(28);
  });
  it("drops records without a name", () => {
    expect(normalizeCelebrity({ net_worth: 5 })).toBeNull();
  });
  it("ranks the exact name first", () => {
    const a = normalizeCelebrity({ name: "michael b jordan" })!;
    const b = normalizeCelebrity({ name: "michael jordan" })!;
    expect(rankMatches("Michael Jordan", [a, b])[0].name).toBe("Michael Jordan");
  });
  it("uses the old tool's wealth bands", () => {
    expect(wealthTier(2.2e9)).toBe("Billionaire");
    expect(wealthTier(16e6)).toBe("Wealthy");
    expect(wealthTier(null)).toBeNull();
  });
});

describe("leap-day option", () => {
  it("keeps 1 March by default and uses 28 February for the celebrity tool", () => {
    expect(birthdayInYear({ y: 2000, m: 2, d: 29 }, 2023)).toEqual({ y: 2023, m: 3, d: 1 });
    expect(birthdayInYear({ y: 2000, m: 2, d: 29 }, 2023, "feb28")).toEqual({ y: 2023, m: 2, d: 28 });
    const feb28 = calculateAge("2000-02-29", "2023-02-28", { leapDay: "feb28" });
    const mar1 = calculateAge("2000-02-29", "2023-02-28");
    expect(feb28.ok && feb28.value.years).toBe(23);
    expect(mar1.ok && mar1.value.years).toBe(22);
  });
});

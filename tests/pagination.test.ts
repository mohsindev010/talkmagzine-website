import { describe, expect, it } from "vitest";
import { pageWindow, parsePage } from "../src/lib/pagination";

describe("pagination", () => {
  it("shows first, last and neighbours with gaps", () => {
    expect(pageWindow(1, 18)).toEqual([1, 2, "gap", 18]);
    expect(pageWindow(9, 18)).toEqual([1, "gap", 8, 9, 10, "gap", 18]);
    expect(pageWindow(3, 4)).toEqual([1, 2, 3, 4]);
    expect(pageWindow(1, 1)).toEqual([1]);
  });

  it("accepts only whole page numbers", () => {
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("2")).toBe(2);
    for (const bad of ["0", "-1", "2.5", "abc", "999999"]) expect(parsePage(bad)).toBeNull();
  });
});

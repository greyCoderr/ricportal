import { describe, expect, it } from "vitest";
import {
  currentSchoolYearSchema,
  dailyRateSchema,
  normalizeRate,
  systemSettingsUpdateSchema,
} from "./settings.js";

describe("System settings rules (J3b)", () => {
  it("the daily rate is 0 to 1000 with at most two decimals", () => {
    for (const ok of ["0", "25", "25.5", "25.50", "1000", "1000.00", " 30 "]) {
      expect(dailyRateSchema.safeParse(ok).success).toBe(true);
    }
    for (const bad of [
      "",
      "-1",
      "1000.01",
      "1001",
      "12.345",
      "abc",
      "1e3",
      "10000",
    ]) {
      expect(dailyRateSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("the rate is stored with two decimals, without a float", () => {
    expect(normalizeRate("30.5")).toBe("30.50");
    expect(normalizeRate("25")).toBe("25.00");
    expect(normalizeRate("007")).toBe("7.00");
    expect(normalizeRate("0")).toBe("0.00");
    expect(normalizeRate("0.05")).toBe("0.05");
    expect(normalizeRate("1000.00")).toBe("1000.00");
  });

  it("the school year is two years in a row", () => {
    expect(currentSchoolYearSchema.safeParse("2026-2027").success).toBe(true);
    for (const bad of ["2026-2028", "2026-2026", "2026", "26-27"]) {
      expect(currentSchoolYearSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("an update needs at least one known field; unknown keys are dropped", () => {
    expect(systemSettingsUpdateSchema.safeParse({}).success).toBe(false);
    expect(
      systemSettingsUpdateSchema.safeParse({ jwtSecret: "x" }).success,
    ).toBe(false);
    const parsed = systemSettingsUpdateSchema.parse({
      notedByName: "  Jose Reyes ",
      jwtSecret: "x",
    });
    expect(parsed).toEqual({ notedByName: "Jose Reyes" });
  });

  it("a signatory is at most 100 characters and may be empty", () => {
    expect(
      systemSettingsUpdateSchema.safeParse({ approvedByName: "" }).success,
    ).toBe(true);
    expect(
      systemSettingsUpdateSchema.safeParse({ approvedByName: "x".repeat(101) })
        .success,
    ).toBe(false);
  });
});

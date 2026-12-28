import { addDays } from "@ricportal/shared";
import { describe, expect, it } from "vitest";
import { repeatMenu } from "../prisma/demo-menu.js";

// J6 (DEC-069): the DSWD demo file covers 84 days (12 weeks). A demo on a later
// or earlier date repeats them, so each dish stays on its own weekday.
const FIRST = "2026-09-17";
const real = Array.from({ length: 84 }, (_, index) => ({
  date: addDays(FIRST, index),
  menuName: `Dish ${String(index)}`,
}));

describe("repeatMenu", () => {
  it("adds nothing where every date has a menu", () => {
    expect(repeatMenu(real, "2026-10-01", "2026-11-30")).toEqual([]);
  });

  it("fills only the missing dates, each from 12 weeks before", () => {
    const days = repeatMenu(real, "2026-12-01", "2026-12-31");
    expect(days).toHaveLength(22);
    expect(days[0]).toEqual({ date: "2026-12-10", source: real[0] });
    expect(days.at(-1)?.date).toBe("2026-12-31");
  });

  it("works years later and before the first date", () => {
    expect(repeatMenu(real, "2028-02-28", "2028-03-01")).toHaveLength(3);
    const before = repeatMenu(real, "2026-09-16", "2026-09-17");
    expect(before).toEqual([{ date: "2026-09-16", source: real[83] }]);
  });

  it("adds nothing when there is no menu to repeat", () => {
    expect(repeatMenu([], "2026-12-01", "2026-12-31")).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { budgetUse } from "./budget";

// J3(d): the share of the budget a day's sub-total uses, in whole cents.
describe("budgetUse", () => {
  it("under the budget: the share used and what is left", () => {
    expect(budgetUse("306.00", "450.00")).toEqual({
      usedPercent: 68,
      barPercent: 68,
      over: false,
      difference: "144.00",
    });
  });

  it("exactly the budget is 100 percent and not over", () => {
    expect(budgetUse("450.00", "450.00")).toEqual({
      usedPercent: 100,
      barPercent: 100,
      over: false,
      difference: "0.00",
    });
  });

  it("over the budget: the bar stops at 100, the text says by how much", () => {
    expect(budgetUse("612.50", "450.00")).toEqual({
      usedPercent: 136,
      barPercent: 100,
      over: true,
      difference: "162.50",
    });
  });

  it("rounds the share down, so a cent under never reads 100 percent", () => {
    expect(budgetUse("449.99", "450.00").usedPercent).toBe(99);
  });

  it("works on cents, not floats", () => {
    // 0.1 + 0.2 style errors would show 0.30000000000000004.
    expect(budgetUse("0.30", "0.60").difference).toBe("0.30");
    expect(budgetUse("1234567.89", "1234567.90").difference).toBe("0.01");
  });

  it("a budget of 0 (no children): nothing used is 0, anything used is over", () => {
    expect(budgetUse("0.00", "0.00")).toMatchObject({
      usedPercent: 0,
      barPercent: 0,
      over: false,
    });
    expect(budgetUse("10.00", "0.00")).toMatchObject({
      barPercent: 100,
      over: true,
      difference: "10.00",
    });
  });
});

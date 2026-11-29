import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AnyPurchaseRequest } from "../api";
import { BudgetLine } from "./BudgetLine";

function pr(subtotal: string, isOverBudget: boolean): AnyPurchaseRequest {
  return {
    date: "2026-11-10",
    status: "OPEN",
    menuName: "CHICKEN TINOLA",
    prNo: "SF-2026-004",
    items: [],
    subtotal,
    budget: "450.00",
    enrolledCount: 18,
    ratePerChild: "25.00",
    isOverBudget,
  } as unknown as AnyPurchaseRequest;
}

describe("BudgetLine (J3d)", () => {
  it("shows the budget in words and a bar of the share used", () => {
    render(<BudgetLine pr={pr("306.00", false)} />);
    expect(
      screen.getByText("Budget PHP 450.00 = 18 children x PHP 25.00"),
    ).toBeDefined();
    const bar = screen.getByRole("progressbar", { name: "Budget used" });
    expect(bar.getAttribute("aria-valuenow")).toBe("68");
    expect(bar.getAttribute("aria-valuetext")).toBe("68% of the budget used");
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("68%");
    expect(fill.classList).toContain("bg-success");
    expect(
      screen.getByText("PHP 306.00 used (68%), PHP 144.00 left."),
    ).toBeDefined();
    expect(screen.queryByText("The sub-total is over the budget.")).toBe(null);
  });

  it("over the budget: a full bar in the danger color and the warning", () => {
    render(<BudgetLine pr={pr("612.50", true)} />);
    const bar = screen.getByRole("progressbar", { name: "Budget used" });
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    expect(bar.getAttribute("aria-valuetext")).toBe("136% of the budget used");
    const fill = bar.firstElementChild as HTMLElement;
    expect(fill.style.width).toBe("100%");
    expect(fill.classList).toContain("bg-danger-text");
    expect(
      screen.getByText("PHP 612.50 used (136%), PHP 162.50 over the budget."),
    ).toBeDefined();
    expect(screen.getByText("The sub-total is over the budget.")).toBeDefined();
  });

  it("shows nothing when the budget is hidden (a Parent's view, DEC-026)", () => {
    const { container } = render(
      <BudgetLine
        pr={{
          ...pr("10.00", false),
          budget: undefined,
          ratePerChild: undefined,
        }}
      />,
    );
    expect(container.innerHTML).toBe("");
  });
});

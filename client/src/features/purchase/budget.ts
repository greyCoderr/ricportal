// J3(d): how much of a day's budget the sub-total uses. Money is counted in
// whole cents, so no float error reaches the text (amounts have at most two
// decimals, as the API sends them).

function toCents(amount: string): number {
  const [whole = "0", fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
}

function fromCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const fraction = cents % 100;
  return `${String(whole)}.${String(fraction).padStart(2, "0")}`;
}

export type BudgetUse = {
  // Rounded down, so a cent under the budget never reads 100.
  usedPercent: number;
  // The bar's width: never more than 100.
  barPercent: number;
  over: boolean;
  // What is left, or by how much it is over.
  difference: string;
};

export function budgetUse(subtotal: string, budget: string): BudgetUse {
  const used = toCents(subtotal);
  const limit = toCents(budget);
  const over = used > limit;
  let usedPercent: number;
  if (limit === 0) {
    usedPercent = used === 0 ? 0 : 100;
  } else {
    usedPercent = Math.floor((used * 100) / limit);
  }
  return {
    usedPercent,
    barPercent: Math.min(100, usedPercent),
    over,
    difference: fromCents(Math.abs(limit - used)),
  };
}

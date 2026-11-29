import { cx } from "../../../components/ui/styles";
import { formatPeso } from "../../../lib/format";
import type { AnyPurchaseRequest } from "../api";
import { budgetUse } from "../budget";

// The budget in words, a bar of the share used and what is left (J3d). Not
// shown when the budget is hidden, as for a Parent (DEC-026).
export function BudgetLine({ pr }: { pr: AnyPurchaseRequest }) {
  if (pr.budget === undefined || pr.ratePerChild === undefined) {
    return null;
  }
  const use = budgetUse(pr.subtotal, pr.budget);
  return (
    <div className="flex flex-col gap-1 text-13">
      <p className="tabular-nums">
        Budget {formatPeso(pr.budget)} = {pr.enrolledCount} children x{" "}
        {formatPeso(pr.ratePerChild)}
      </p>
      <div
        role="progressbar"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={use.barPercent}
        aria-valuetext={`${String(use.usedPercent)}% of the budget used`}
        className="h-2.5 w-full max-w-md overflow-hidden rounded-full border border-border-subtle bg-surface"
      >
        <div
          className={cx("h-full", use.over ? "bg-danger-text" : "bg-success")}
          style={{ width: `${String(use.barPercent)}%` }}
        />
      </div>
      <p className="text-text-secondary tabular-nums">
        {formatPeso(pr.subtotal)} used ({use.usedPercent}%),{" "}
        {use.over
          ? `${formatPeso(use.difference)} over the budget.`
          : `${formatPeso(use.difference)} left.`}
      </p>
      {pr.isOverBudget === true && (
        <p className="font-medium text-warning-text">
          The sub-total is over the budget.
        </p>
      )}
    </div>
  );
}

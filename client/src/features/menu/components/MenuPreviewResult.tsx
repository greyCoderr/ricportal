import type { MenuPreview } from "@ricportal/shared";
import { useState } from "react";
import { Banner, Button, Card, Checkbox, Table } from "../../../components/ui";
import { formatDate } from "../../../lib/format";

export function MenuPreviewResult({
  preview,
  onConfirm,
  confirming,
}: {
  preview: MenuPreview;
  // true when the Admin agreed to replace the dates that already have a menu.
  onConfirm: (replace: boolean) => void;
  confirming: boolean;
}) {
  // BR-08, J3a: overlapping dates are replaced only after an explicit yes, and
  // never when a Purchase Request exists on them (then there is no token).
  // Kept per token, so a new preview always starts unticked.
  const [agreedToken, setAgreedToken] = useState<string | null>(null);
  const agreed = agreedToken !== null && agreedToken === preview.token;
  const replacing = preview.token !== null && preview.overlaps.length > 0;
  const warnings = [
    ...preview.warnings,
    ...preview.batches.flatMap((batch) =>
      batch.warnings.map((text) => `${batch.sheetName}: ${text}`),
    ),
  ];
  return (
    <Card>
      <h2 className="mb-2 text-18 font-semibold">{preview.fileName}</h2>
      {preview.batches.length > 0 && (
        <Table
          cardsOnPhone
          caption="Sheets found in the file"
          rows={preview.batches}
          rowKey={(row) => row.sheetName}
          columns={[
            { key: "sheet", header: "Sheet", render: (row) => row.sheetName },
            { key: "pr", header: "PR No.", render: (row) => row.prNo },
            {
              key: "date",
              header: "PR date",
              render: (row) => formatDate(row.prDate),
            },
            {
              key: "period",
              header: "Period",
              render: (row) =>
                `${formatDate(row.periodStart)} to ${formatDate(row.periodEnd)}`,
            },
            {
              key: "days",
              header: "Days",
              align: "right",
              render: (row) => String(row.days),
            },
          ]}
        />
      )}
      <div className="mt-3 flex flex-col gap-2">
        {preview.errors.length > 0 && (
          <Banner tone="danger" title="This file cannot be imported">
            <ul className="list-disc pl-4">
              {preview.errors.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </Banner>
        )}
        {preview.blockedDates.length > 0 && (
          <Banner tone="danger" title="These dates cannot be replaced">
            Purchase Requests already exist on {preview.blockedDates.length}{" "}
            date(s) that already have a menu. Remove them from the file and
            upload it again.
            <ul className="mt-1 list-disc pl-4">
              {preview.blockedDates.map((date) => (
                <li key={date}>{formatDate(date)}</li>
              ))}
            </ul>
          </Banner>
        )}
        {preview.blockedDates.length === 0 && preview.overlaps.length > 0 && (
          <Banner tone="warning" title="These dates already have a menu">
            {preview.overlaps.length} date(s) overlap, from{" "}
            {formatDate(preview.overlaps[0] ?? "")} to{" "}
            {formatDate(preview.overlaps.at(-1) ?? "")}.{" "}
            {replacing
              ? "Importing this file replaces their menu."
              : "Remove them from the file and upload it again."}
          </Banner>
        )}
        {warnings.length > 0 && (
          <Banner tone="warning" title="Please check">
            <ul className="list-disc pl-4">
              {warnings.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </Banner>
        )}
      </div>
      {preview.token !== null && (
        <div className="mt-3 flex flex-col items-start gap-2">
          {replacing && (
            <Checkbox
              label={`Replace the menu on these ${String(preview.overlaps.length)} date(s)`}
              checked={agreed}
              onChange={(event) => {
                setAgreedToken(event.target.checked ? preview.token : null);
              }}
            />
          )}
          <Button
            loading={confirming}
            disabled={replacing && !agreed}
            onClick={() => {
              onConfirm(replacing);
            }}
          >
            {replacing ? "Replace and import" : "Confirm import"}
          </Button>
        </div>
      )}
    </Card>
  );
}

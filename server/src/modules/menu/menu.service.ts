import { randomUUID } from "node:crypto";
import {
  formatNumericDate,
  type CalendarDay,
  type MenuBatchDto,
  type MenuConfirmResult,
  type MenuPreview,
} from "@ricportal/shared";
import { fromDbDate } from "../../core/dates.js";
import {
  ConflictError,
  RuleViolationError,
  StateInvalidError,
} from "../../core/errors.js";
import type { MenuRepository } from "./menu.repository.js";
import { parseMenuWorkbook, type ParsedBatch } from "./parser.js";

const PREVIEW_LIFETIME_MS = 30 * 60 * 1000;
const MAX_OPEN_PREVIEWS = 50;

type HeldPreview = {
  batches: ParsedBatch[];
  fileName: string;
  uploadedBy: number;
  expiresAt: number;
  // The dates the preview showed as already having a menu (BR-08).
  replaces: string[];
};

const OVERLAP_MESSAGE =
  "Some dates in this file already have a menu. Remove the overlap from the file and upload it again.";

const dateCount = (count: number) =>
  `${String(count)} ${count === 1 ? "date" : "dates"}`;

function blockedMessage(dates: string[]): string {
  const list =
    dates.length === 0 ? "" : `: ${dates.map(formatNumericDate).join(", ")}`;
  return `The menu cannot be replaced because Purchase Requests already exist on these dates${list}. Remove them from the file and upload it again.`;
}

export function createMenuService(deps: {
  repository: MenuRepository;
  now: () => Date;
}) {
  const { repository, now } = deps;
  // The file is never stored: only its parsed result, for 30 minutes (DEC-036).
  const previews = new Map<string, HeldPreview>();

  function dropExpired(at: number): void {
    for (const [token, preview] of previews) {
      if (preview.expiresAt <= at) {
        previews.delete(token);
      }
    }
  }

  return {
    async preview(input: {
      buffer: Buffer;
      fileName: string;
      uploadedBy: number;
    }): Promise<MenuPreview> {
      let parsed: Awaited<ReturnType<typeof parseMenuWorkbook>>;
      try {
        parsed = await parseMenuWorkbook(input.buffer);
      } catch {
        // Parser text never reaches the client.
        throw new RuleViolationError(
          "This file could not be read as an Excel workbook.",
        );
      }

      const dates = parsed.batches.flatMap((batch) =>
        batch.days.map((day) => day.feedingDate),
      );
      const overlaps =
        dates.length === 0 ? [] : await repository.findExistingDates(dates);
      const blockedDates =
        await repository.findDatesWithPurchaseRequests(overlaps);

      // Overlapping dates can be replaced after explicit confirmation, unless
      // a Purchase Request exists on any of them (BR-08, J3a).
      let token: string | null = null;
      if (parsed.errors.length === 0 && blockedDates.length === 0) {
        const at = now().getTime();
        dropExpired(at);
        if (previews.size >= MAX_OPEN_PREVIEWS) {
          previews.clear();
        }
        token = randomUUID();
        previews.set(token, {
          batches: parsed.batches,
          fileName: input.fileName,
          uploadedBy: input.uploadedBy,
          expiresAt: at + PREVIEW_LIFETIME_MS,
          replaces: overlaps,
        });
      }

      return {
        token,
        fileName: input.fileName,
        batches: parsed.batches.map((batch) => ({
          sheetName: batch.sheetName,
          prNo: batch.prNo,
          prDate: batch.prDate,
          periodStart: batch.periodStart,
          periodEnd: batch.periodEnd,
          days: batch.days.length,
          warnings: batch.warnings,
        })),
        warnings: parsed.warnings,
        errors: parsed.errors,
        overlaps,
        blockedDates,
      };
    },

    async confirm(token: string, replace = false): Promise<MenuConfirmResult> {
      const held = previews.get(token);
      if (held === undefined || held.expiresAt <= now().getTime()) {
        previews.delete(token);
        throw new StateInvalidError(
          "This preview has expired. Please upload the file again.",
        );
      }
      // Replacing needs the Admin's explicit yes. The preview stays open, so
      // they can confirm it with the replacement.
      if (held.replaces.length > 0 && !replace) {
        throw new ConflictError(
          `This file replaces the menu on ${dateCount(held.replaces.length)} that already have one. Confirm the replacement to import it.`,
        );
      }
      // One use only, so confirming twice cannot import twice.
      previews.delete(token);

      const dates = held.batches.flatMap((batch) =>
        batch.days.map((day) => day.feedingDate),
      );
      // Only the dates the Admin saw in the preview may be replaced.
      const result = await repository.saveBatches({
        batches: held.batches,
        fileName: held.fileName,
        uploadedBy: held.uploadedBy,
        replace: replace ? held.replaces : [],
      });
      if (result.kind === "overlap") {
        throw new ConflictError(OVERLAP_MESSAGE);
      }
      if (result.kind === "blocked") {
        throw new ConflictError(blockedMessage(result.dates));
      }
      return {
        batches: held.batches.length,
        days: dates.length,
        replaced: result.replaced,
      };
    },

    async listBatches(input: { skip: number; take: number }) {
      const { rows, total } = await repository.listBatches(input);
      const dtos: MenuBatchDto[] = rows.map((row) => ({
        id: row.id,
        sheetName: row.sheetName,
        fileName: row.fileName,
        prNo: row.prNo,
        prDate: fromDbDate(row.prDate),
        periodStart: fromDbDate(row.periodStart),
        periodEnd: fromDbDate(row.periodEnd),
        days: row._count.days,
        createdAt: row.createdAt.toISOString(),
      }));
      return { rows: dtos, total };
    },

    async calendar(from: string, to: string): Promise<CalendarDay[]> {
      const rows = await repository.listDays(from, to);
      return rows.map((row) => ({
        date: fromDbDate(row.feedingDate),
        dayNo: row.dayNo,
        dayName: row.dayName,
        menuName: row.menuName,
        prNo: row.batch.prNo,
        prDate: fromDbDate(row.batch.prDate),
      }));
    },
  };
}

export type MenuService = ReturnType<typeof createMenuService>;

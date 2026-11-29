import { fromDbDate, toDbDate } from "../../core/dates.js";
import { prismaErrorCode } from "../../core/db-errors.js";
import type { PrismaClient } from "../../generated/prisma/client.js";
import type { ParsedBatch } from "./parser.js";

export type SaveResult =
  | { kind: "saved"; replaced: number }
  | { kind: "overlap" }
  | { kind: "blocked"; dates: string[] };

// Leaves the transaction so it rolls back, carrying why.
class Stop extends Error {
  readonly result: Exclude<SaveResult, { kind: "saved" }>;

  constructor(result: Exclude<SaveResult, { kind: "saved" }>) {
    super(result.kind);
    this.result = result;
  }
}

export function createMenuRepository(prisma: PrismaClient) {
  return {
    async findExistingDates(dates: string[]): Promise<string[]> {
      const rows = await prisma.menuDay.findMany({
        where: { feedingDate: { in: dates.map(toDbDate) } },
        select: { feedingDate: true },
        orderBy: { feedingDate: "asc" },
      });
      return rows.map((row) => fromDbDate(row.feedingDate));
    },

    // Overlapping dates that have a Purchase Request in any center (BR-08).
    async findDatesWithPurchaseRequests(dates: string[]): Promise<string[]> {
      if (dates.length === 0) {
        return [];
      }
      const rows = await prisma.menuDay.findMany({
        where: {
          feedingDate: { in: dates.map(toDbDate) },
          purchaseRequests: { some: {} },
        },
        select: { feedingDate: true },
        orderBy: { feedingDate: "asc" },
      });
      return rows.map((row) => fromDbDate(row.feedingDate));
    },

    // All batches or nothing. `replace` lists the dates the Admin agreed to
    // replace; any other date that already has a menu, or a replaced date with
    // a Purchase Request, stops the whole import (BR-08, J3a). The unique
    // feeding_date and the Purchase Request foreign key catch a write that
    // lands between the check and the save.
    async saveBatches(input: {
      batches: ParsedBatch[];
      fileName: string;
      uploadedBy: number;
      replace: string[];
    }): Promise<SaveResult> {
      const dates = input.batches.flatMap((batch) =>
        batch.days.map((day) => day.feedingDate),
      );
      const allowed = new Set(input.replace);
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.menuDay.findMany({
            where: { feedingDate: { in: dates.map(toDbDate) } },
            select: {
              id: true,
              batchId: true,
              feedingDate: true,
              _count: { select: { purchaseRequests: true } },
            },
            orderBy: { feedingDate: "asc" },
          });
          if (
            existing.some((day) => !allowed.has(fromDbDate(day.feedingDate)))
          ) {
            throw new Stop({ kind: "overlap" });
          }
          const blocked = existing
            .filter((day) => day._count.purchaseRequests > 0)
            .map((day) => fromDbDate(day.feedingDate));
          if (blocked.length > 0) {
            throw new Stop({ kind: "blocked", dates: blocked });
          }

          if (existing.length > 0) {
            await tx.menuDay.deleteMany({
              where: { id: { in: existing.map((day) => day.id) } },
            });
            // An emptied batch goes; a batch with days left keeps them and its
            // period shrinks to those days.
            for (const batchId of new Set(existing.map((day) => day.batchId))) {
              const left = await tx.menuDay.aggregate({
                where: { batchId },
                _min: { feedingDate: true },
                _max: { feedingDate: true },
              });
              if (
                left._min.feedingDate === null ||
                left._max.feedingDate === null
              ) {
                await tx.menuBatch.delete({ where: { id: batchId } });
              } else {
                await tx.menuBatch.update({
                  where: { id: batchId },
                  data: {
                    periodStart: left._min.feedingDate,
                    periodEnd: left._max.feedingDate,
                  },
                });
              }
            }
          }

          for (const batch of input.batches) {
            const created = await tx.menuBatch.create({
              data: {
                sheetName: batch.sheetName,
                fileName: input.fileName,
                prNo: batch.prNo,
                prDate: toDbDate(batch.prDate),
                periodStart: toDbDate(batch.periodStart),
                periodEnd: toDbDate(batch.periodEnd),
                uploadedBy: input.uploadedBy,
              },
              select: { id: true },
            });
            await tx.menuDay.createMany({
              data: batch.days.map((day) => ({
                batchId: created.id,
                feedingDate: toDbDate(day.feedingDate),
                dayNo: day.dayNo,
                dayName: day.dayName,
                menuName: day.menuName,
              })),
            });
          }
          return { kind: "saved", replaced: existing.length } as const;
        });
      } catch (error) {
        if (error instanceof Stop) {
          return error.result;
        }
        // P2002: a date was imported meanwhile. P2003: a Purchase Request was
        // opened on a replaced date meanwhile. Either way nothing was saved.
        const code = prismaErrorCode(error);
        if (code === "P2002") {
          return { kind: "overlap" };
        }
        if (code === "P2003") {
          return { kind: "blocked", dates: [] };
        }
        throw error;
      }
    },

    async listBatches(input: { skip: number; take: number }) {
      const [rows, total] = await prisma.$transaction([
        prisma.menuBatch.findMany({
          orderBy: { periodStart: "desc" },
          skip: input.skip,
          take: input.take,
          include: { _count: { select: { days: true } } },
        }),
        prisma.menuBatch.count(),
      ]);
      return { rows, total };
    },

    listDays(from: string, to: string) {
      return prisma.menuDay.findMany({
        where: { feedingDate: { gte: toDbDate(from), lte: toDbDate(to) } },
        orderBy: { feedingDate: "asc" },
        include: { batch: { select: { prNo: true, prDate: true } } },
      });
    },
  };
}

export type MenuRepository = ReturnType<typeof createMenuRepository>;

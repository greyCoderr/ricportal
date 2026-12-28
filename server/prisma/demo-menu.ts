import { addDays, daysBetween } from "@ricportal/shared";
import { fromDbDate, toDbDate } from "../src/core/dates.js";
import type { PrismaClient } from "../src/generated/prisma/client.js";

// The DSWD demo file covers 84 days from 2026-09-17. For a demo on any other
// date the seed repeats it (DEC-069). 84 days are 12 whole weeks, so each dish
// stays on its own weekday. Demo data only; the app never does this.
const CYCLE_DAYS = 84;
const REPEAT_SHEET = "Demo repeat";

export function repeatMenu<Day extends { date: string }>(
  real: readonly Day[],
  from: string,
  to: string,
): { date: string; source: Day }[] {
  const byDate = new Map(real.map((day) => [day.date, day]));
  const first = real[0]?.date;
  if (first === undefined) {
    return [];
  }
  const days: { date: string; source: Day }[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (byDate.has(date)) {
      continue;
    }
    // The same place in the 12 weeks that start on the first real date.
    const offset = daysBetween(first, date) % CYCLE_DAYS;
    const source = byDate.get(
      addDays(first, offset < 0 ? offset + CYCLE_DAYS : offset),
    );
    if (source !== undefined) {
      days.push({ date, source });
    }
  }
  return days;
}

// Takes the repeated days of the last seed away and adds the ones this date
// needs. A repeated day that another center has a Purchase Request on stays.
export async function fillDemoMenu(
  prisma: PrismaClient,
  range: { from: string; to: string },
  uploadedBy: number,
): Promise<void> {
  await prisma.menuDay.deleteMany({
    where: {
      batch: { sheetName: REPEAT_SHEET },
      purchaseRequests: { none: {} },
    },
  });
  await prisma.menuBatch.deleteMany({
    where: { sheetName: REPEAT_SHEET, days: { none: {} } },
  });

  const rows = await prisma.menuDay.findMany({
    orderBy: { feedingDate: "asc" },
    include: { batch: true },
  });
  const all = rows.map((row) => ({
    ...row,
    date: fromDbDate(row.feedingDate),
  }));
  const taken = new Set(all.map((row) => row.date));
  const missing = repeatMenu(
    all.filter((row) => row.batch.sheetName !== REPEAT_SHEET),
    range.from,
    range.to,
  ).filter((day) => !taken.has(day.date));
  const [first, last] = [missing[0], missing.at(-1)];
  if (first === undefined || last === undefined) {
    return;
  }
  await prisma.menuBatch.create({
    data: {
      sheetName: REPEAT_SHEET,
      fileName: first.source.batch.fileName,
      prNo: first.source.batch.prNo,
      prDate: first.source.batch.prDate,
      periodStart: toDbDate(first.date),
      periodEnd: toDbDate(last.date),
      uploadedBy,
      days: {
        create: missing.map(({ date, source }) => ({
          feedingDate: toDbDate(date),
          dayNo: source.dayNo,
          dayName: source.dayName,
          menuName: source.menuName,
        })),
      },
    },
  });
}

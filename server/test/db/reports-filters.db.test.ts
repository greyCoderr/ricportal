import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { buildApp, loginAs, seedWorld } from "./api-harness.js";
import { createTestPrisma, resetDatabase } from "./test-database.js";

// J3(e): the Admin Reports queue filtered by status, center and month. The
// month is the month of the period's first day, as the Month column shows it.

type Agent = Awaited<ReturnType<typeof loginAs>>;
type Row = {
  id: number;
  centerName: string;
  periodStart: string;
  status: string;
};

let prisma: PrismaClient;
let app: ReturnType<typeof buildApp>;
let world: Awaited<ReturnType<typeof seedWorld>>;
let admin: Agent;
const ids: Record<string, number> = {};

beforeAll(() => {
  prisma = createTestPrisma();
});
afterAll(async () => {
  await prisma.$disconnect();
});

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

beforeEach(async () => {
  await resetDatabase(prisma);
  app = buildApp(prisma, { now: () => new Date("2027-01-05T02:00:00Z") });
  world = await seedWorld(prisma);
  const reports: [
    string,
    number,
    number,
    string,
    string,
    "SUBMITTED" | "NEED_REVISION" | "APPROVED",
    string,
  ][] = [
    // name, center, teacher, period start, end, status, submitted
    [
      "aOct",
      world.centerA.id,
      world.teacherA.id,
      "2026-10-19",
      "2026-10-23",
      "APPROVED",
      "2026-10-24",
    ],
    [
      "aCross",
      world.centerA.id,
      world.teacherA.id,
      "2026-10-26",
      "2026-11-01",
      "NEED_REVISION",
      "2026-11-02",
    ],
    [
      "aNov",
      world.centerA.id,
      world.teacherA.id,
      "2026-11-02",
      "2026-11-06",
      "SUBMITTED",
      "2026-11-07",
    ],
    [
      "bNov",
      world.centerB.id,
      world.teacherB.id,
      "2026-11-09",
      "2026-11-13",
      "NEED_REVISION",
      "2026-11-14",
    ],
    [
      "bDec",
      world.centerB.id,
      world.teacherB.id,
      "2026-12-31",
      "2026-12-31",
      "SUBMITTED",
      "2027-01-02",
    ],
  ];
  for (const [name, centerId, teacherId, start, end, status, at] of reports) {
    const row = await prisma.report.create({
      data: {
        centerId,
        teacherId,
        type: "LIQUIDATION",
        periodStart: day(start),
        periodEnd: day(end),
        status,
        submittedAt: new Date(`${at}T02:00:00.000Z`),
      },
    });
    ids[name] = row.id;
  }
  admin = await loginAs(app, "admin.t");
});

async function list(agent: Agent, query = "") {
  const res = await agent.get(`/api/reports${query === "" ? "" : `?${query}`}`);
  expect(res.status).toBe(200);
  const body = res.body as { data: Row[]; meta: { total: number } };
  return { ids: body.data.map((row) => row.id), total: body.meta.total };
}

const named = (...names: string[]) => names.map((name) => ids[name]);

describe("GET /api/reports filters (J3e)", () => {
  it("no filter: every center's reports, newest first", async () => {
    expect(await list(admin)).toEqual({
      ids: named("bDec", "bNov", "aNov", "aCross", "aOct"),
      total: 5,
    });
  });

  it("status, as before", async () => {
    expect((await list(admin, "status=NEED_REVISION")).ids).toEqual(
      named("bNov", "aCross"),
    );
  });

  it("center: the Admin sees one center's reports", async () => {
    expect(await list(admin, `centerId=${String(world.centerB.id)}`)).toEqual({
      ids: named("bDec", "bNov"),
      total: 2,
    });
  });

  it("month: by the period's first day, the same month the Month column shows", async () => {
    // aCross starts in October, so it is October's, though it ends in November.
    expect((await list(admin, "month=2026-11")).ids).toEqual(
      named("bNov", "aNov"),
    );
    expect((await list(admin, "month=2026-10")).ids).toEqual(
      named("aCross", "aOct"),
    );
  });

  it("month: the last day of the month is in it, the first of the next is not", async () => {
    expect((await list(admin, "month=2026-12")).ids).toEqual(named("bDec"));
    expect(await list(admin, "month=2027-01")).toEqual({ ids: [], total: 0 });
  });

  it("all three together, and the total follows the filter", async () => {
    expect(
      await list(
        admin,
        `status=SUBMITTED&centerId=${String(world.centerA.id)}&month=2026-11`,
      ),
    ).toEqual({ ids: named("aNov"), total: 1 });
  });

  it("a Teacher: month works on the own center; another center is 404", async () => {
    const teacher = await loginAs(app, "teacher.a");
    expect((await list(teacher, "month=2026-11")).ids).toEqual(named("aNov"));
    expect(
      (await list(teacher, `centerId=${String(world.centerA.id)}`)).ids,
    ).toEqual(named("aNov", "aCross", "aOct"));
    expect(
      (await teacher.get(`/api/reports?centerId=${String(world.centerB.id)}`))
        .status,
    ).toBe(404);
  });

  it("refuses a bad month, center or status", async () => {
    for (const query of [
      "month=2026-13",
      "month=2026-1",
      "month=11-2026",
      "month=2026-11-01",
      "centerId=abc",
      "centerId=0",
      "status=PENDING",
    ]) {
      const res = await admin.get(`/api/reports?${query}`);
      expect(res.status, query).toBe(400);
    }
  });
});

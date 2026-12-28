import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedDemo } from "../../prisma/demo-seed.js";
import { seedBase } from "../../prisma/seed-base.js";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import { buildApp, loginAs } from "./api-harness.js";
import { TEST_DEFAULT_PASSWORD } from "../test-config.js";
import { createTestPrisma, resetDatabase } from "./test-database.js";

const NOW = new Date("2026-11-10T02:00:00Z");
const OPTIONS = { now: NOW, bcryptCost: 4 };
// One demo seed locks 16 days and submits and reviews 3 reports. It ran in 6 s
// with free memory but went past 15 s when the laptop was low (POLISH_LOG,
// 2026-11-17). Only the tests that run a whole seed get this; the first seed of
// each block runs in its beforeAll (60 s hook timeout).
const RESEED_TIMEOUT = 60_000;

let prisma: PrismaClient;
let app: ReturnType<typeof buildApp>;

const CURRENT_YEAR = "2026-2027";
const EARLIER_YEAR = "2025-2026";

async function counts() {
  return {
    teachers: await prisma.user.count({ where: { role: "TEACHER" } }),
    parents: await prisma.user.count({ where: { role: "PARENT" } }),
    students: await prisma.student.count({
      where: { schoolYear: CURRENT_YEAR },
    }),
    earlierStudents: await prisma.student.count({
      where: { schoolYear: EARLIER_YEAR },
    }),
    menuDays: await prisma.menuDay.count(),
    assignments: await prisma.feedingAssignment.count(),
    purchaseRequests: await prisma.purchaseRequest.count(),
    items: await prisma.purchaseItem.count(),
    // Locked days outside a report: the demo's one locked day.
    locked: await prisma.purchaseRequest.count({
      where: { status: "LOCKED", submittedReportId: null },
    }),
    reports: await prisma.report.count(),
    reviews: await prisma.reportReview.count(),
    snapshots: await prisma.liquidationSnapshot.count(),
  };
}

async function reportStatuses() {
  const rows = await prisma.report.findMany({
    orderBy: { periodStart: "asc" },
  });
  return rows.map((row) => [
    row.periodStart.toISOString().slice(0, 10),
    row.periodEnd.toISOString().slice(0, 10),
    row.status,
  ]);
}

const rehearsalReports = () =>
  prisma.report.count({
    where: { periodStart: new Date("2026-11-09T00:00:00Z") },
  });

// What the first seed made; every re-seed below must bring exactly this back,
// whatever the tests before it did.
let seeded: Awaited<ReturnType<typeof counts>>;
let seededReports: Awaited<ReturnType<typeof reportStatuses>>;

async function reseedRestores(options = OPTIONS) {
  await seedDemo(prisma, options);
  expect(await counts()).toEqual(seeded);
  expect(await reportStatuses()).toEqual(seededReports);
  // At the test clock no seeded report starts on 2026-11-09, so a report
  // there is a rehearsal leftover. At the later clock the seeded SUBMITTED
  // report starts on that date, and the two checks above cover it.
  if (options === OPTIONS) {
    expect(await rehearsalReports()).toBe(0);
  }
}

beforeAll(async () => {
  prisma = createTestPrisma();
  await resetDatabase(prisma);
  await seedBase(prisma, {
    ADMIN_USERNAME: "admin",
    ADMIN_PASSWORD: "Admin2026!",
    BCRYPT_COST: 4,
  });
  app = buildApp(prisma, { now: () => NOW });
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe("seedDemo", () => {
  // The first seed (with the menu import) runs here, not inside a 15 s test.
  beforeAll(async () => {
    await seedDemo(prisma, OPTIONS);
    seeded = await counts();
    seededReports = await reportStatuses();
  });

  it("creates the demo state: accounts, 18 children, the menu, a locked day", async () => {
    const state = seeded;
    expect(state.teachers).toBe(1);
    expect(state.parents).toBe(4);
    expect(state.students).toBe(18);
    expect(state.earlierStudents).toBe(4);
    expect(state.menuDays).toBe(84);
    expect(state.assignments).toBeGreaterThan(0);
    expect(state.purchaseRequests).toBeGreaterThanOrEqual(3);
    expect(state.locked).toBe(1);
    // The three school weeks before this week, newest first: waiting for
    // review, sent back, approved.
    expect(seededReports).toEqual([
      ["2026-10-19", "2026-10-23", "APPROVED"],
      ["2026-10-26", "2026-10-30", "NEED_REVISION"],
      ["2026-11-02", "2026-11-06", "SUBMITTED"],
    ]);

    const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
    expect((await teacher.get("/api/students")).status).toBe(200);
    const parent = await loginAs(app, "parent1", "Demo2026!");
    const schedule = await parent.get(
      "/api/parent-schedule?from=2026-11-09&to=2026-11-15",
    );
    expect((schedule.body as { data: unknown[] }).data.length).toBeGreaterThan(
      0,
    );
  });

  it("each week has a team of 4, and each feeding day 2 of them (D4)", async () => {
    const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
    const res = await teacher.get("/api/assignments/week?week=2026-11-09");
    const { team, days } = (
      res.body as {
        data: {
          team: { username: string }[];
          days: { menuName: string | null; parents: unknown[] }[];
        };
      }
    ).data;
    expect(team.map((row) => row.username).sort()).toEqual([
      "parent1",
      "parent2",
      "parent3",
      "parent4",
    ]);
    const feeding = days.filter((day) => day.menuName !== null);
    expect(feeding.length).toBeGreaterThan(0);
    for (const day of feeding) {
      expect(day.parents).toHaveLength(2);
    }
  });

  it("the partly filled day has rows by the Teacher and by a Parent (D3)", async () => {
    const rows = await prisma.purchaseItem.findMany({
      where: {
        purchaseRequest: { feedingDate: new Date("2026-11-10T00:00:00Z") },
      },
    });
    const teacher = await prisma.user.findUniqueOrThrow({
      where: { username: "teacher.sibujo" },
    });
    const parent2 = await prisma.user.findUniqueOrThrow({
      where: { username: "parent2" },
    });
    const creators = new Set(rows.map((row) => row.createdBy));
    expect(creators).toEqual(new Set([teacher.id, parent2.id]));
  });

  it("the partly filled day has rows with and without costs", async () => {
    const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
    const day = await teacher.get("/api/purchase-requests/2026-11-10");
    const items = (
      day.body as {
        data: { status: string; items: { unitCost: string | null }[] };
      }
    ).data;
    expect(items.status).toBe("OPEN");
    expect(items.items.some((item) => item.unitCost !== null)).toBe(true);
    expect(items.items.some((item) => item.unitCost === null)).toBe(true);
  });

  it(
    "running it again with no changes gives the same state",
    async () => {
      await reseedRestores();
    },
    RESEED_TIMEOUT,
  );

  it(
    "re-running restores the state and unlocks the demo accounts",
    async () => {
      // Things a rehearsal leaves behind.
      const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
      await teacher.post("/api/students").send({
        lastName: "Rehearsal",
        firstName: "Child",
        gender: "M",
        birthdate: "2023-01-15",
        weightKg: "14.00",
        heightCm: "95.0",
        parentGuardianName: "Someone Else",
      });
      const sibujo = await prisma.center.findUniqueOrThrow({
        where: { name: "Sibujo" },
      });
      await request(app).post("/api/auth/parent-signup").send({
        fullName: "Rehearsal Parent",
        username: "rehearsal.parent",
        mobile: "09171234567",
        centerId: sibujo.id,
        password: "Parent2026pw",
        confirmPassword: "Parent2026pw",
      });
      for (let i = 0; i < 6; i += 1) {
        await request(app)
          .post("/api/auth/login")
          .send({ username: "parent2", password: "Wrong2026pw" });
      }
      await request(app)
        .post("/api/auth/login")
        .send({ username: "admin", password: "Wrong2026pw" });
      await teacher.post("/api/purchase-requests/2026-11-09/unlock");

      await reseedRestores();

      await loginAs(app, "parent2", "Demo2026!");
      const admin = await prisma.user.findUniqueOrThrow({
        where: { username: "admin" },
      });
      expect(admin.failedLoginCount).toBe(0);
      expect(admin.lockedUntil).toBe(null);
      expect(
        await prisma.user.findUnique({
          where: { username: "rehearsal.parent" },
        }),
      ).toBe(null);
    },
    RESEED_TIMEOUT,
  );

  // The old "whole rehearsal of the click path" test, in three parts.
  it(
    "rehearsal 1: the Teacher the Admin added is removed",
    async () => {
      const admin = await loginAs(app, "admin", "Admin2026!");
      const bahay = await prisma.center.findUniqueOrThrow({
        where: { name: "Bahay" },
      });
      const added = await admin.post("/api/teachers").send({
        fullName: "Liza Ramos",
        username: "teacher.bahay",
        centerId: bahay.id,
      });
      expect(added.status).toBe(201);
      const bahayTeacher = await loginAs(
        app,
        "teacher.bahay",
        TEST_DEFAULT_PASSWORD,
      );
      expect(
        (
          await bahayTeacher.post("/api/auth/change-password").send({
            currentPassword: TEST_DEFAULT_PASSWORD,
            newPassword: "Bahay2026pw",
            confirmPassword: "Bahay2026pw",
          })
        ).status,
      ).toBe(200);

      await reseedRestores();

      expect(
        await prisma.user.findUnique({ where: { username: "teacher.bahay" } }),
      ).toBe(null);
    },
    RESEED_TIMEOUT,
  );

  it(
    "rehearsal 2: a Parent who joined the team and added a row is removed",
    async () => {
      const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
      const sibujo = await prisma.center.findUniqueOrThrow({
        where: { name: "Sibujo" },
      });
      await request(app).post("/api/auth/parent-signup").send({
        fullName: "Rehearsal Parent",
        username: "rehearsal.parent",
        mobile: "09171234567",
        centerId: sibujo.id,
        password: "Parent2026pw",
        confirmPassword: "Parent2026pw",
      });
      const joined = await prisma.user.findUniqueOrThrow({
        where: { username: "rehearsal.parent" },
      });
      expect(
        (await teacher.post(`/api/parents/${String(joined.id)}/approve`))
          .status,
      ).toBe(200);
      expect(
        (
          await teacher.put("/api/assignments/week").send({
            week: "2026-11-09",
            teamParentIds: [joined.id],
            days: [{ date: "2026-11-10", parentIds: [joined.id] }],
          })
        ).status,
      ).toBe(200);
      const parent = await loginAs(app, "rehearsal.parent", "Parent2026pw");
      expect(
        (
          await parent
            .post("/api/purchase-requests/2026-11-10/items")
            .send({ description: "Calamansi" })
        ).status,
      ).toBe(201);

      await reseedRestores();

      expect(
        await prisma.user.findUnique({
          where: { username: "rehearsal.parent" },
        }),
      ).toBe(null);
      // Every demo account works again, and the locked day is locked again.
      for (const username of ["teacher.sibujo", "parent1", "parent4"]) {
        await loginAs(app, username, "Demo2026!");
      }
      const fresh = await loginAs(app, "teacher.sibujo", "Demo2026!");
      const day = await fresh.get("/api/purchase-requests/2026-11-09");
      expect((day.body as { data: { status: string } }).data.status).toBe(
        "LOCKED",
      );
    },
    RESEED_TIMEOUT,
  );

  it(
    "rehearsal 3: a whole report cycle leaves only the seeded reports",
    async () => {
      const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
      const admin = await loginAs(app, "admin", "Admin2026!");
      // Submit, send back, resubmit, approve.
      const range = { from: "2026-11-09", to: "2026-11-09" };
      const submitted = await teacher
        .post("/api/liquidation/submit")
        .send(range);
      expect(submitted.status).toBe(201);
      const id = (submitted.body as { data: { id: number } }).data.id;
      expect(
        (
          await admin.post(`/api/reports/${String(id)}/review`).send({
            decision: "NEED_REVISION",
            feedback: "Please check the rice.",
          })
        ).status,
      ).toBe(200);
      expect(
        (await teacher.post("/api/purchase-requests/2026-11-09/lock")).status,
      ).toBe(200);
      expect(
        (await teacher.post("/api/liquidation/submit").send(range)).status,
      ).toBe(201);
      expect(
        (
          await admin
            .post(`/api/reports/${String(id)}/review`)
            .send({ decision: "APPROVED" })
        ).status,
      ).toBe(200);
      expect(await rehearsalReports()).toBe(1);

      await reseedRestores();
    },
    RESEED_TIMEOUT,
  );

  it(
    "a submitted report from a rehearsal is cleared too",
    async () => {
      const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
      const range = { from: "2026-11-09", to: "2026-11-09" };
      expect(
        (await teacher.post("/api/liquidation/submit").send(range)).status,
      ).toBe(201);
      expect(await prisma.report.count()).toBe(seeded.reports + 1);

      await reseedRestores();
    },
    RESEED_TIMEOUT,
  );

  it(
    "a demo Parent moved to another center does not block a re-run",
    async () => {
      const bahay = await prisma.center.findUniqueOrThrow({
        where: { name: "Bahay" },
      });
      await prisma.user.update({
        where: { username: "parent3" },
        data: { centerId: bahay.id },
      });

      await reseedRestores();

      const parent3 = await prisma.user.findUniqueOrThrow({
        where: { username: "parent3" },
        include: { center: true },
      });
      expect(parent3.center?.name).toBe("Sibujo");
      await loginAs(app, "parent3", "Demo2026!");
    },
    RESEED_TIMEOUT,
  );
});

// The Developer's dev database is seeded on 2026-11-17: the reports follow the
// clock, so Report Status and Admin Feedback have one report in each state.
describe("seedDemo reports and earlier school year (J2)", () => {
  const LATER = { now: new Date("2026-11-17T02:00:00Z"), bcryptCost: 4 };

  beforeAll(async () => {
    await seedDemo(prisma, LATER);
    seeded = await counts();
    seededReports = await reportStatuses();
  });

  it("makes one report in each state for the three weeks before this one", async () => {
    expect(await reportStatuses()).toEqual([
      ["2026-10-26", "2026-10-30", "APPROVED"],
      ["2026-11-02", "2026-11-06", "NEED_REVISION"],
      ["2026-11-09", "2026-11-13", "SUBMITTED"],
    ]);
    const sibujo = await prisma.center.findUniqueOrThrow({
      where: { name: "Sibujo" },
    });
    expect(
      await prisma.report.count({ where: { centerId: { not: sibujo.id } } }),
    ).toBe(0);

    const admin = await loginAs(app, "admin", "Admin2026!");
    const queue = await admin.get("/api/reports");
    expect(queue.status).toBe(200);
    const rows = (queue.body as { data: { total: string }[] }).data;
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(Number(row.total)).toBeGreaterThan(0);
    }
  });

  it("the sent-back report has the Admin's feedback for the Teacher (D10)", async () => {
    const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
    const res = await teacher.get("/api/reports/feedback");
    expect(res.status).toBe(200);
    const rows = (
      res.body as {
        data: {
          periodStart: string;
          feedback: string;
          reportStatus: string;
        }[];
      }
    ).data;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      periodStart: "2026-11-02",
      reportStatus: "NEED_REVISION",
    });
    expect(rows[0]?.feedback.length).toBeGreaterThan(0);
  });

  it("the earlier school year has a few students, read-only", async () => {
    const teacher = await loginAs(app, "teacher.sibujo", "Demo2026!");
    const earlier = await teacher.get(
      `/api/students?schoolYear=${EARLIER_YEAR}`,
    );
    expect(earlier.status).toBe(200);
    expect((earlier.body as { meta: { total: number } }).meta.total).toBe(4);
    const current = await teacher.get("/api/students");
    expect((current.body as { meta: { total: number } }).meta.total).toBe(18);
  });

  it(
    "re-running gives the same state",
    async () => {
      await reseedRestores(LATER);
    },
    RESEED_TIMEOUT,
  );
});

// The DSWD demo file ends on 2026-12-09. A demo after it still needs a schedule
// and a report in each state (J6, DEC-069).
describe("seedDemo after the menu file ends", () => {
  const AFTER = { now: new Date("2026-12-29T02:00:00Z"), bcryptCost: 4 };

  beforeAll(async () => {
    await seedDemo(prisma, AFTER);
    seeded = await counts();
    seededReports = await reportStatuses();
  });

  it("has this week's schedule, a locked day and three reports", async () => {
    expect(seeded.locked).toBe(1);
    expect(seededReports).toEqual([
      ["2026-12-07", "2026-12-11", "APPROVED"],
      ["2026-12-14", "2026-12-18", "NEED_REVISION"],
      ["2026-12-21", "2026-12-25", "SUBMITTED"],
    ]);
    const parent = await loginAs(app, "parent1", "Demo2026!");
    const schedule = await parent.get(
      "/api/parent-schedule?from=2026-12-28&to=2027-01-10",
    );
    expect((schedule.body as { data: unknown[] }).data.length).toBeGreaterThan(
      0,
    );
  });

  it("repeats the dish of 12 weeks before, in a batch marked as a demo repeat", async () => {
    const [day, source] = await Promise.all(
      ["2026-12-28", "2026-10-05"].map((date) =>
        prisma.menuDay.findUniqueOrThrow({
          where: { feedingDate: new Date(`${date}T00:00:00Z`) },
          include: { batch: true },
        }),
      ),
    );
    expect(day?.menuName).toBe(source?.menuName);
    expect(day?.batch.sheetName).toBe("Demo repeat");
    expect(source?.batch.sheetName).not.toBe("Demo repeat");
  });

  it(
    "re-running gives the same state",
    async () => {
      await reseedRestores(AFTER);
    },
    RESEED_TIMEOUT,
  );

  it(
    "a seed inside the file's dates removes the repeated days",
    async () => {
      await seedDemo(prisma, OPTIONS);
      expect(await prisma.menuDay.count()).toBe(84);
      expect(await prisma.menuBatch.count()).toBe(2);
    },
    RESEED_TIMEOUT,
  );
});

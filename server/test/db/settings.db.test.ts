import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "../../src/generated/prisma/client.js";
import {
  buildApp,
  loginAs,
  seedMenuDays,
  seedStudents,
  seedWorld,
} from "./api-harness.js";
import { createTestPrisma, resetDatabase } from "./test-database.js";

// J3(b): the Admin's System settings, reached from the Admin Profile. The
// daily rate changes only days that are not locked (BR-10); a locked day keeps
// the rate frozen when it was locked.

const OPEN_DAY = "2026-11-10";
const LOCKED_DAY = "2026-11-09";

type Agent = Awaited<ReturnType<typeof loginAs>>;
type Settings = {
  perChildDailyRate: string;
  currentSchoolYear: string;
  approvedByName: string;
  approvedByTitle: string;
  notedByName: string;
  notedByTitle: string;
};

let prisma: PrismaClient;
let app: ReturnType<typeof buildApp>;
let world: Awaited<ReturnType<typeof seedWorld>>;
let admin: Agent;

beforeAll(() => {
  prisma = createTestPrisma();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase(prisma);
  app = buildApp(prisma, { now: () => new Date("2026-11-12T02:00:00Z") });
  world = await seedWorld(prisma);
  await prisma.setting.createMany({
    data: [
      { key: "currentSchoolYear", value: "2026-2027" },
      { key: "perChildDailyRate", value: "25.00" },
    ],
  });
  admin = await loginAs(app, "admin.t");
});

const settingsOf = async (agent: Agent) =>
  (
    (await agent.get("/api/settings")).body as {
      data: Settings;
    }
  ).data;

const fieldsOf = (body: unknown) =>
  (body as { error: { details: { field: string }[] } }).error.details.map(
    (detail) => detail.field,
  );

describe("GET /api/settings", () => {
  it("shows the stored values, and empty signatories until they are set", async () => {
    expect(await settingsOf(admin)).toEqual({
      perChildDailyRate: "25.00",
      currentSchoolYear: "2026-2027",
      approvedByName: "",
      approvedByTitle: "",
      notedByName: "",
      notedByTitle: "",
    });
  });
});

describe("PATCH /api/settings", () => {
  it("saves the changed values, trimmed, and the rate with two decimals", async () => {
    const res = await admin.patch("/api/settings").send({
      perChildDailyRate: "30.5",
      approvedByName: "  Maria Santos ",
      approvedByTitle: "Municipal Agriculturist",
    });
    expect(res.status).toBe(200);
    const expected = {
      perChildDailyRate: "30.50",
      currentSchoolYear: "2026-2027",
      approvedByName: "Maria Santos",
      approvedByTitle: "Municipal Agriculturist",
      notedByName: "",
      notedByTitle: "",
    };
    expect((res.body as { data: Settings }).data).toEqual(expected);
    expect(await settingsOf(admin)).toEqual(expected);
  });

  it("accepts the ends of the rate range and clears a signatory with an empty text", async () => {
    for (const rate of ["0", "1000", "1000.00", "0.05"]) {
      expect(
        (await admin.patch("/api/settings").send({ perChildDailyRate: rate }))
          .status,
      ).toBe(200);
    }
    expect((await settingsOf(admin)).perChildDailyRate).toBe("0.05");

    await admin.patch("/api/settings").send({ notedByName: "Jose Reyes" });
    await admin.patch("/api/settings").send({ notedByName: "" });
    expect((await settingsOf(admin)).notedByName).toBe("");
  });

  it("refuses a bad rate, school year or name, and saves nothing", async () => {
    const bad: [Record<string, unknown>, string][] = [
      [{ perChildDailyRate: "1000.01" }, "perChildDailyRate"],
      [{ perChildDailyRate: "-1" }, "perChildDailyRate"],
      [{ perChildDailyRate: "12.345" }, "perChildDailyRate"],
      [{ perChildDailyRate: "abc" }, "perChildDailyRate"],
      [{ perChildDailyRate: "" }, "perChildDailyRate"],
      [{ currentSchoolYear: "2026-2028" }, "currentSchoolYear"],
      [{ currentSchoolYear: "2026" }, "currentSchoolYear"],
      [{ approvedByName: "x".repeat(101) }, "approvedByName"],
      [
        { perChildDailyRate: "40.00", notedByTitle: "y".repeat(101) },
        "notedByTitle",
      ],
    ];
    for (const [body, field] of bad) {
      const res = await admin.patch("/api/settings").send(body);
      expect(res.status).toBe(400);
      expect(fieldsOf(res.body)).toContain(field);
    }
    expect(await settingsOf(admin)).toMatchObject({
      perChildDailyRate: "25.00",
      currentSchoolYear: "2026-2027",
      notedByTitle: "",
    });
  });

  it("a body with nothing to change is refused", async () => {
    expect((await admin.patch("/api/settings").send({})).status).toBe(400);
  });

  it("unknown keys are not stored", async () => {
    const res = await admin
      .patch("/api/settings")
      .send({ notedByName: "Jose Reyes", jwtSecret: "nope" });
    expect(res.status).toBe(200);
    expect(
      await prisma.setting.findUnique({ where: { key: "jwtSecret" } }),
    ).toBe(null);
  });

  it("a new school year changes which children are current", async () => {
    await seedStudents(prisma, world.centerA.id, 3);
    const teacher = await loginAs(app, "teacher.a");
    const total = async (path: string) =>
      ((await teacher.get(path)).body as { meta: { total: number } }).meta
        .total;
    expect(await total("/api/students")).toBe(3);

    expect(
      (
        await admin
          .patch("/api/settings")
          .send({ currentSchoolYear: "2027-2028" })
      ).status,
    ).toBe(200);
    expect(await total("/api/students")).toBe(0);
    expect(await total("/api/students?schoolYear=2026-2027")).toBe(3);
  });
});

describe("the daily rate changes only days that are not locked (BR-10)", () => {
  it("a locked day keeps its frozen rate; an open day shows the new one", async () => {
    await seedMenuDays(prisma, world.admin.id, [
      [LOCKED_DAY, "PORK PICADILLO"],
      [OPEN_DAY, "CHICKEN TINOLA"],
    ]);
    await seedStudents(prisma, world.centerA.id, 18);
    const teacher = await loginAs(app, "teacher.a");
    for (const date of [LOCKED_DAY, OPEN_DAY]) {
      expect(
        (
          await teacher
            .post(`/api/purchase-requests/${date}/items`)
            .send({ description: "Rice" })
        ).status,
      ).toBe(201);
    }
    expect(
      (await teacher.post(`/api/purchase-requests/${LOCKED_DAY}/lock`)).status,
    ).toBe(200);

    expect(
      (await admin.patch("/api/settings").send({ perChildDailyRate: "30" }))
        .status,
    ).toBe(200);

    const day = async (date: string) =>
      (
        (await teacher.get(`/api/purchase-requests/${date}`)).body as {
          data: { status: string; ratePerChild: string; budget: string };
        }
      ).data;
    expect(await day(LOCKED_DAY)).toMatchObject({
      status: "LOCKED",
      ratePerChild: "25.00",
      budget: "450.00",
    });
    expect(await day(OPEN_DAY)).toMatchObject({
      status: "OPEN",
      ratePerChild: "30.00",
      budget: "540.00",
    });
  });
});

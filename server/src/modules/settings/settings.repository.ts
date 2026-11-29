import type { PrismaClient } from "../../generated/prisma/client.js";

// Read by other modules; the Admin edits them in System settings (J3b).
export const DEFAULT_SCHOOL_YEAR = "2026-2027";

export function createSettingsRepository(prisma: PrismaClient) {
  async function read(key: string): Promise<string | null> {
    const row = await prisma.setting.findUnique({
      where: { key },
      select: { value: true },
    });
    return row?.value ?? null;
  }

  return {
    read,
    async currentSchoolYear(): Promise<string> {
      return (await read("currentSchoolYear")) ?? DEFAULT_SCHOOL_YEAR;
    },

    // The stored values of these keys; a missing key is left out.
    async readMany(keys: readonly string[]): Promise<Map<string, string>> {
      const rows = await prisma.setting.findMany({
        where: { key: { in: [...keys] } },
        select: { key: true, value: true },
      });
      return new Map(rows.map((row) => [row.key, row.value]));
    },

    // All or nothing.
    async writeMany(entries: [key: string, value: string][]): Promise<void> {
      await prisma.$transaction(
        entries.map(([key, value]) =>
          prisma.setting.upsert({
            where: { key },
            create: { key, value },
            update: { value },
          }),
        ),
      );
    },
  };
}

export type SettingsRepository = ReturnType<typeof createSettingsRepository>;

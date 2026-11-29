import {
  normalizeRate,
  SYSTEM_SETTING_KEYS,
  type SystemSettingsDto,
  type systemSettingsUpdateSchema,
} from "@ricportal/shared";
import type { z } from "zod";
import {
  DEFAULT_SCHOOL_YEAR,
  type SettingsRepository,
} from "./settings.repository.js";

// The seeded rate (docs/SPRINT_SHORTCUTS.md S4), used while none is stored.
const DEFAULT_RATE = "25.00";

// J3(b): System settings for the Admin. The rate is read live by the Purchase
// Request editor, so it changes only days that are not locked; a locked day
// keeps the rate it froze (BR-10).
export function createSettingsService(repository: SettingsRepository) {
  async function get(): Promise<SystemSettingsDto> {
    const stored = await repository.readMany(SYSTEM_SETTING_KEYS);
    const text = (key: (typeof SYSTEM_SETTING_KEYS)[number]) =>
      stored.get(key) ?? "";
    return {
      perChildDailyRate: stored.get("perChildDailyRate") ?? DEFAULT_RATE,
      currentSchoolYear: stored.get("currentSchoolYear") ?? DEFAULT_SCHOOL_YEAR,
      approvedByName: text("approvedByName"),
      approvedByTitle: text("approvedByTitle"),
      notedByName: text("notedByName"),
      notedByTitle: text("notedByTitle"),
    };
  }

  return {
    get,

    async update(
      input: z.output<typeof systemSettingsUpdateSchema>,
    ): Promise<SystemSettingsDto> {
      const entries: [string, string][] = [];
      for (const key of SYSTEM_SETTING_KEYS) {
        const value = input[key];
        if (value !== undefined) {
          entries.push([
            key,
            key === "perChildDailyRate" ? normalizeRate(value) : value,
          ]);
        }
      }
      await repository.writeMany(entries);
      return get();
    },
  };
}

export type SettingsService = ReturnType<typeof createSettingsService>;

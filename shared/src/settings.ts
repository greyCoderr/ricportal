import { z } from "zod";
import { schoolYearSchema } from "./students.js";

// J3(b): the System settings the Admin edits from the Admin Profile. The keys
// are the rows of the settings table that the other modules read.

const RATE_MESSAGE =
  "Enter an amount from 0 to 1000, with at most two decimals.";
const NAME_MESSAGE = "Use at most 100 characters.";

export const dailyRateSchema = z
  .string()
  .trim()
  .regex(/^\d{1,4}(\.\d{1,2})?$/, RATE_MESSAGE)
  .refine((value) => Number(value) <= 1000, RATE_MESSAGE);

// "30.5" as "30.50", "007" as "7.00". For a value dailyRateSchema accepted
// (at most 4 digits, at most 2 decimals), so no float is used.
export function normalizeRate(value: string): string {
  const [whole = "0", fraction = ""] = value.split(".");
  const digits = whole.replace(/^0+(?=\d)/, "");
  return `${digits}.${fraction.padEnd(2, "0")}`;
}

// 2026-2027: the second year follows the first.
export const currentSchoolYearSchema = schoolYearSchema.refine(
  (value) => Number(value.slice(5)) === Number(value.slice(0, 4)) + 1,
  "The second year must follow the first, like 2026-2027.",
);

// The signatories printed on the liquidation forms. Empty clears one.
const signatorySchema = z.string().trim().max(100, NAME_MESSAGE);

const settingsFields = {
  perChildDailyRate: dailyRateSchema,
  currentSchoolYear: currentSchoolYearSchema,
  approvedByName: signatorySchema,
  approvedByTitle: signatorySchema,
  notedByName: signatorySchema,
  notedByTitle: signatorySchema,
};

export const SYSTEM_SETTING_KEYS = Object.keys(settingsFields) as Array<
  keyof typeof settingsFields
>;

// Only the fields sent are changed; unknown keys are dropped.
export const systemSettingsUpdateSchema = z
  .object(settingsFields)
  .partial()
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: "Change at least one setting.",
  });

export type SystemSettingsUpdateInput = z.input<
  typeof systemSettingsUpdateSchema
>;

export type SystemSettingsDto = {
  perChildDailyRate: string;
  currentSchoolYear: string;
  approvedByName: string;
  approvedByTitle: string;
  notedByName: string;
  notedByTitle: string;
};

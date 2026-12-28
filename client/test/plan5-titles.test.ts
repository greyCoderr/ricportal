import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// J2 (DEC-056): the Admin and Teacher frames draw page titles at 27 to 32 px
// when scaled to 1440 px. jsdom has no CSS, so the token itself is read.
const TOKENS = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), "../src/styles/tokens.css"),
  "utf8",
);

describe("page titles on a desktop", () => {
  it("are at least 24 px at 1366 and 27 px at 1440, and never over 32 px", () => {
    const match =
      /--text-40:\s*clamp\((\d+)px,\s*([\d.]+)rem,\s*(\d+)px\);/.exec(TOKENS);
    const [min, rem, max] = [match?.[1], match?.[2], match?.[3]].map(Number);
    const rootPx = (width: number) =>
      Math.min(16, Math.max(12, 6.08 + 0.00433 * width));
    const size = (width: number) =>
      Math.min(max ?? 0, Math.max(min ?? 0, (rem ?? 0) * rootPx(width)));
    expect(size(1366)).toBeGreaterThanOrEqual(24);
    expect(size(1440)).toBeGreaterThanOrEqual(27);
    expect(size(1920)).toBeLessThanOrEqual(32);
  });
});

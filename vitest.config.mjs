import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Three groups (DEC-019, DEC-021):
// - unit: shared and server, no database.
// - db: real ricportal_test database. The global setup checks the guard and
//   runs `prisma migrate deploy`; files run one at a time.
// - client: React tests in jsdom with Testing Library.
const DB_TESTS = "server/test/db/**/*.test.ts";

export default defineConfig({
  test: {
    // At most 2 test workers (DEC-035); inline projects inherit this.
    maxWorkers: 2,
    projects: [
      {
        test: {
          name: "unit",
          include: [
            "shared/{src,test}/**/*.test.ts",
            "server/{src,test}/**/*.test.ts",
            "scripts/**/*.test.mjs",
          ],
          exclude: ["**/node_modules/**", "**/dist/**", DB_TESTS],
        },
      },
      {
        test: {
          name: "db",
          include: [DB_TESTS],
          exclude: ["**/node_modules/**", "**/dist/**"],
          globalSetup: ["server/test/db/global-setup.ts"],
          fileParallelism: false,
          testTimeout: 15_000,
          hookTimeout: 60_000,
        },
      },
      {
        plugins: [react()],
        test: {
          name: "client",
          environment: "jsdom",
          include: ["client/{src,test}/**/*.test.{ts,tsx}"],
          exclude: ["**/node_modules/**", "**/dist/**"],
          setupFiles: ["client/test/setup.ts"],
          // jsdom is slow on this machine; client tests only (DEC-029).
          testTimeout: 15_000,
        },
      },
    ],
  },
});

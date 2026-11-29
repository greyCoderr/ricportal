import process from "node:process";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ESLINT_HEAP_MB,
  STEP_NAMES,
  planSteps,
} from "./check-lite.mjs";

// J4(d): the whole check, one step at a time in its own process, one test
// worker, so a 3.8 GB laptop can run it.
const names = (plan) => plan.steps.map((step) => step.name);
const lintArgs = (plan) =>
  plan.steps.find((step) => step.name === "lint")?.runs[0]?.args ?? [];

describe("planSteps", () => {
  it("runs every step, in this order, by default", () => {
    const plan = planSteps([], {});
    expect(plan.error).toBe(null);
    expect(names(plan)).toEqual([
      "codegen",
      "typecheck",
      "lint",
      "format",
      "unit",
      "db",
      "client",
      "build",
    ]);
    expect(STEP_NAMES).toEqual(names(plan));
  });

  it("every test step uses one worker", () => {
    const withOneWorker = planSteps([], {}).steps.filter((step) =>
      step.runs.some((run) => run.args.includes("--maxWorkers=1")),
    );
    expect(withOneWorker.map((step) => step.name)).toEqual([
      "unit",
      "db",
      "client",
    ]);
  });

  it("lint gets the ESLint heap and the cache", () => {
    const args = lintArgs(planSteps([], {}));
    expect(DEFAULT_ESLINT_HEAP_MB).toBe(3072);
    expect(args[0]).toBe("--max-old-space-size=3072");
    expect(args).toContain("--cache");
  });

  it("ESLINT_HEAP_MB changes the heap, within 1024 to 8192", () => {
    expect(lintArgs(planSteps([], { ESLINT_HEAP_MB: "2048" }))[0]).toBe(
      "--max-old-space-size=2048",
    );
    for (const bad of ["512", "9000", "lots", "2048.5"]) {
      expect(planSteps([], { ESLINT_HEAP_MB: bad }).error).toMatch(
        /ESLINT_HEAP_MB/,
      );
    }
    expect(planSteps([], { ESLINT_HEAP_MB: "" }).error).toBe(null);
  });

  it("--from starts at a step, to resume after a failure", () => {
    expect(names(planSteps(["--from=db"], {}))).toEqual([
      "db",
      "client",
      "build",
    ]);
  });

  it("--skip leaves steps out, for example db when MySQL is off", () => {
    expect(names(planSteps(["--skip=db,build"], {}))).toEqual([
      "codegen",
      "typecheck",
      "lint",
      "format",
      "unit",
      "client",
    ]);
  });

  it("an unknown step or option is refused before anything runs", () => {
    expect(planSteps(["--from=tests"], {}).error).toMatch(
      /Unknown step "tests"/,
    );
    expect(planSteps(["--skip=db,nope"], {}).error).toMatch(
      /Unknown step "nope"/,
    );
    expect(planSteps(["--fast"], {})).toEqual({
      steps: [],
      error: 'Unknown option "--fast". Use --from=<step> or --skip=<step,...>.',
    });
  });

  it("every run starts node itself, with no shell", () => {
    for (const step of planSteps([], {}).steps) {
      for (const run of step.runs) {
        expect(run.command).toBe(process.execPath);
      }
    }
  });
});

// J4(d), DEC-064: the whole check for a 3.8 GB laptop. Each step runs in its
// own Node process, one after another, so its memory is freed before the next
// one starts; the tests use one worker; the first failure stops the run.
//
//   npm run check                  every step
//   npm run check -- --from=db     resume at a step after a failure
//   npm run check -- --skip=db     leave steps out (db needs MySQL running)
//   ESLINT_HEAP_MB=2048            a smaller ESLint heap (1024 to 8192)
//
// Every step starts node directly (no npm, npx or shell), so it behaves the
// same in PowerShell and on GitHub Actions.
import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const DEFAULT_ESLINT_HEAP_MB = 3072; // DEC-035
const MIN_HEAP_MB = 1024;
const MAX_HEAP_MB = 8192;

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const bin = (relative) =>
  path.join(ROOT, "node_modules", ...relative.split("/"));
const vitest = (project) => [
  bin("vitest/vitest.mjs"),
  "run",
  "--project",
  project,
  "--maxWorkers=1",
];

// Each step is one or more commands, each run as `node <args>` in `cwd`.
function allSteps(heapMb) {
  return [
    {
      name: "codegen",
      // The Prisma client, then the shared package the others import.
      runs: [
        {
          args: [
            bin("prisma/build/index.js"),
            "generate",
            "--config",
            "prisma/prisma.config.ts",
          ],
          cwd: path.join(ROOT, "server"),
        },
        { args: [bin("typescript/bin/tsc"), "-b", "shared"], cwd: ROOT },
      ],
    },
    {
      name: "typecheck",
      runs: [{ args: [bin("typescript/bin/tsc"), "-b"], cwd: ROOT }],
    },
    {
      name: "lint",
      runs: [
        {
          args: [
            `--max-old-space-size=${String(heapMb)}`,
            bin("eslint/bin/eslint.js"),
            "--cache",
            ".",
          ],
          cwd: ROOT,
        },
      ],
    },
    {
      name: "format",
      runs: [
        { args: [bin("prettier/bin/prettier.cjs"), "--check", "."], cwd: ROOT },
      ],
    },
    { name: "unit", runs: [{ args: vitest("unit"), cwd: ROOT }] },
    { name: "db", runs: [{ args: vitest("db"), cwd: ROOT }] },
    { name: "client", runs: [{ args: vitest("client"), cwd: ROOT }] },
    {
      name: "build",
      // typecheck already ran tsc -b, which also builds the server.
      runs: [
        {
          args: [bin("vite/bin/vite.js"), "build"],
          cwd: path.join(ROOT, "client"),
        },
      ],
    },
  ];
}

export const STEP_NAMES = allSteps(DEFAULT_ESLINT_HEAP_MB).map(
  (step) => step.name,
);

function readHeap(env) {
  const raw = env.ESLINT_HEAP_MB;
  if (raw === undefined || raw === "") {
    return { heap: DEFAULT_ESLINT_HEAP_MB, error: null };
  }
  const heap = Number(raw);
  if (!Number.isInteger(heap) || heap < MIN_HEAP_MB || heap > MAX_HEAP_MB) {
    return {
      heap: DEFAULT_ESLINT_HEAP_MB,
      error: `ESLINT_HEAP_MB must be a whole number from ${String(MIN_HEAP_MB)} to ${String(MAX_HEAP_MB)}.`,
    };
  }
  return { heap, error: null };
}

const unknownStep = (name) =>
  `Unknown step "${name}". Steps: ${STEP_NAMES.join(", ")}.`;

// The steps to run; each run is one process. `error` is a message when the
// arguments are wrong; then nothing runs.
export function planSteps(argv, env) {
  const { heap, error: heapError } = readHeap(env);
  if (heapError !== null) {
    return { steps: [], error: heapError };
  }
  let from = null;
  const skip = new Set();
  for (const arg of argv) {
    if (arg.startsWith("--from=")) {
      from = arg.slice("--from=".length);
      if (!STEP_NAMES.includes(from)) {
        return { steps: [], error: unknownStep(from) };
      }
    } else if (arg.startsWith("--skip=")) {
      for (const name of arg.slice("--skip=".length).split(",")) {
        if (!STEP_NAMES.includes(name)) {
          return { steps: [], error: unknownStep(name) };
        }
        skip.add(name);
      }
    } else {
      return {
        steps: [],
        error: `Unknown option "${arg}". Use --from=<step> or --skip=<step,...>.`,
      };
    }
  }
  const start = from === null ? 0 : STEP_NAMES.indexOf(from);
  const steps = allSteps(heap)
    .slice(start)
    .filter((step) => !skip.has(step.name))
    .map((step) => ({
      name: step.name,
      runs: step.runs.map((run) => ({
        command: process.execPath,
        args: run.args,
        cwd: run.cwd,
      })),
    }));
  return { steps, error: null };
}

const write = (text) => process.stdout.write(`${text}\n`);
const since = (at) => ((Date.now() - at) / 1000).toFixed(1);

function main() {
  const plan = planSteps(process.argv.slice(2), process.env);
  if (plan.error !== null) {
    process.stderr.write(`${plan.error}\n`);
    return 2;
  }
  const started = Date.now();
  for (const step of plan.steps) {
    write(`\n=== ${step.name} ===`);
    const at = Date.now();
    for (const run of step.runs) {
      const result = spawnSync(run.command, run.args, {
        cwd: run.cwd,
        stdio: "inherit",
      });
      if (result.status !== 0) {
        const why =
          result.signal === null
            ? `exit code ${String(result.status)}`
            : `signal ${result.signal}`;
        process.stderr.write(
          `\ncheck stopped at "${step.name}" after ${since(at)} s (${why}).\nFix it, then resume with: npm run check -- --from=${step.name}\n`,
        );
        return result.status ?? 1;
      }
    }
    write(`${step.name}: passed in ${since(at)} s`);
  }
  write(`\nAll steps passed in ${since(started)} s.`);
  return 0;
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.exitCode = main();
}

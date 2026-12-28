import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, URL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { watchStdin } from "./dev-api.mjs";

// J4(c), DEC-068: `npm run dev` must start the API although concurrently gives
// it a pipe as standard input.
const SCRIPT = fileURLToPath(new URL("./dev-api.mjs", import.meta.url));
const SERVER_DIR = fileURLToPath(new URL("../server", import.meta.url));
const START_LIMIT_MS = 90_000; // tsx starts slowly on the laptop (DEC-027)

let api;

// The whole tree: on Windows, killing one process leaves its children running.
function stopTree(child) {
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"]);
  } else {
    child.kill("SIGTERM");
  }
}

async function freePort() {
  const probe = createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function answers(url) {
  try {
    await globalThis.fetch(url);
    return true;
  } catch {
    return false;
  }
}

afterEach(async () => {
  if (api !== undefined && api.exitCode === null) {
    const exited = new Promise((resolve) => api.once("exit", resolve));
    stopTree(api);
    await exited;
  }
  api = undefined;
}, 30_000);

describe("dev-api", () => {
  it("passes on a keyboard, and never a pipe", () => {
    expect(watchStdin(true)).toBe("inherit");
    expect(watchStdin(false)).toBe("ignore");
  });

  it("is what the server's dev script runs", () => {
    const { scripts } = JSON.parse(
      readFileSync(new URL("../server/package.json", import.meta.url), "utf8"),
    );
    expect(scripts.dev).toBe(
      "node ../scripts/dev-api.mjs --env-file=../.env src/server.ts",
    );
  });

  it(
    "starts the API while its standard input is an open, silent pipe",
    async () => {
      const port = await freePort();
      // Fake values and no env file. No request here reaches the database.
      api = spawn(process.execPath, [SCRIPT, "src/server.ts"], {
        cwd: SERVER_DIR,
        stdio: ["pipe", "ignore", "ignore"],
        env: {
          ...process.env,
          NODE_ENV: "development",
          PORT: String(port),
          DATABASE_URL: "mysql://nobody@127.0.0.1:1/none",
          LOG_LEVEL: "silent",
        },
      });

      const url = `http://127.0.0.1:${String(port)}/api/no-such-route`;
      const deadline = Date.now() + START_LIMIT_MS;
      let up = await answers(url);
      while (!up && Date.now() < deadline && api.exitCode === null) {
        await sleep(250);
        up = await answers(url);
      }
      expect(up).toBe(true);
    },
    START_LIMIT_MS + 10_000,
  );
});

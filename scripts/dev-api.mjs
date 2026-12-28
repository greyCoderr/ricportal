// J4(c), DEC-068: starts the API for development with `tsx watch`.
//
//   npm run dev            shared watcher, API and client
//   npm run dev:server     shared watcher and API
//
// `tsx watch` reads its standard input (Enter restarts the server) and hands
// the same input to the server it starts. Under concurrently that input is a
// pipe. On Windows a pipe that one process is reading blocks the next process
// that asks about it, so the server could wait forever before its first line.
// The input is therefore passed on only when it is a real keyboard.
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { isatty } from "node:tty";
import { fileURLToPath, pathToFileURL, URL } from "node:url";

const TSX_CLI = fileURLToPath(
  new URL("../node_modules/tsx/dist/cli.mjs", import.meta.url),
);

export function watchStdin(isKeyboard) {
  return isKeyboard ? "inherit" : "ignore";
}

function main() {
  const child = spawn(
    process.execPath,
    [TSX_CLI, "watch", ...process.argv.slice(2)],
    { stdio: [watchStdin(isatty(0)), "inherit", "inherit"] },
  );
  child.on("error", (error) => {
    process.stderr.write(`Could not start tsx: ${error.message}\n`);
    process.exitCode = 1;
  });
  child.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
  // Ctrl+C reaches tsx by itself, so only wait for it to stop. A SIGTERM is
  // sent to this process alone and has to be passed on.
  process.on("SIGINT", () => undefined);
  process.on("SIGTERM", () => child.kill("SIGTERM"));
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main();
}

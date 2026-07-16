import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

import { getObsidianDevEnvironment } from "@/lib/vault-workflow/dev-environment";

const require = createRequire(import.meta.url);
const tsxBin = require.resolve("tsx/cli");
const nextBin = require.resolve("next/dist/bin/next");
const watchScript = path.resolve(
  process.cwd(),
  "scripts",
  "vault",
  "watch-dashboard.ts",
);
const forwardedArgs = process.argv.slice(2);
const children: ChildProcess[] = [];
let shuttingDown = false;

const watcher = spawn(process.execPath, [tsxBin, watchScript, ...forwardedArgs], {
  env: process.env,
  stdio: "inherit",
});
const devServer = spawn(process.execPath, [nextBin, "dev"], {
  env: getObsidianDevEnvironment(),
  stdio: "inherit",
});

children.push(watcher, devServer);

watcher.on("exit", (code, signal) => {
  handleChildExit("vault watcher", code, signal);
});

devServer.on("exit", (code, signal) => {
  handleChildExit("Next dev server", code, signal);
});

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

function handleChildExit(
  label: string,
  code: number | null,
  signal: NodeJS.Signals | null,
) {
  if (shuttingDown) return;

  if (signal) {
    console.error(`${label} stopped by ${signal}.`);
    shutdown(signal);
    return;
  }

  if (code && code !== 0) {
    console.error(`${label} exited with code ${code}.`);
    process.exitCode = code;
    shutdown("SIGTERM");
    return;
  }

  shutdown("SIGTERM");
}

function shutdown(signal: NodeJS.Signals) {
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      child.kill(signal);
    }
  }
}

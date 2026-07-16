import { spawn } from "node:child_process";
import { createRequire } from "node:module";

import { getObsidianDevEnvironment } from "@/lib/vault-workflow/dev-environment";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(2)], {
  env: getObsidianDevEnvironment(),
  stdio: "inherit",
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});


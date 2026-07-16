import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

test("CLI exits 2 when vault path is missing", () => {
  const result = runCli(["--json"], {
    OBSIDIAN_VAULT_PATH: undefined,
  });

  assert.equal(result.status, 2);
  assert.equal(parseFirstJson(result.stdout).error.code, "CONFIGURATION_ERROR");
});

test("CLI exits 2 for invalid vault paths", () => {
  const result = runCli(["--json", "--vault", "/path/that/does/not/exist"], {
    OBSIDIAN_VAULT_PATH: undefined,
  });

  assert.equal(result.status, 2);
  assert.equal(parseFirstJson(result.stdout).valid, false);
});

test("CLI --vault argument takes precedence over OBSIDIAN_VAULT_PATH", async () => {
  await withFixtureVault(
    {
      "Document.md": createDocument("document"),
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--vault", vaultPath], {
        OBSIDIAN_VAULT_PATH: "/path/that/does/not/exist",
      });

      assert.equal(result.status, 0);
      assert.equal(JSON.parse(result.stdout).summary.markdownFiles, 1);
    },
  );
});

test("CLI exits 0 for warnings in normal mode", async () => {
  await withFixtureVault(
    {
      "Agent Log.md": createDocument("agent-log", {
        type: "agent_log",
        managedBy: "agent",
        body: "# Agent Log\n\nEntries go here.",
      }),
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--vault", vaultPath]);
      const json = parseFirstJson(result.stdout);

      assert.equal(result.status, 0);
      assert.equal(json.valid, true);
      assert.equal(json.summary.warnings, 1);
    },
  );
});

test("CLI exits 1 for warnings in strict mode", async () => {
  await withFixtureVault(
    {
      "Agent Log.md": createDocument("agent-log", {
        type: "agent_log",
        managedBy: "agent",
        body: "# Agent Log\n\nEntries go here.",
      }),
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--strict", "--vault", vaultPath]);
      const json = parseFirstJson(result.stdout);

      assert.equal(result.status, 1);
      assert.equal(json.valid, false);
      assert.equal(json.strict, true);
    },
  );
});

test("CLI exits 1 for validation errors", async () => {
  await withFixtureVault(
    {
      "Broken.md": "# Broken\n",
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--vault", vaultPath]);

      assert.equal(result.status, 1);
      assert.equal(parseFirstJson(result.stdout).summary.errors, 1);
    },
  );
});

test("CLI JSON output parses successfully", async () => {
  await withFixtureVault(
    {
      "Document.md": createDocument("document"),
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--vault", vaultPath]);
      const json = JSON.parse(result.stdout);

      assert.equal(result.status, 0);
      assert.equal(json.valid, true);
      assert.equal(json.strict, false);
    },
  );
});

test("CLI findings use deterministic order", async () => {
  await withFixtureVault(
    {
      "B.md": "# Broken B\n",
      "A.md": "# Broken A\n",
    },
    async (vaultPath) => {
      const result = runCli(["--json", "--vault", vaultPath]);
      const json = parseFirstJson(result.stdout);

      assert.equal(result.status, 1);
      assert.deepEqual(
        json.findings.map((finding: { file: string }) => finding.file),
        ["A.md", "B.md"],
      );
    },
  );
});

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string) => Promise<void>,
) {
  const vaultPath = await mkdtemp(path.join(tmpdir(), "vault-cli-"));

  try {
    await Promise.all(
      Object.entries(files).map(async ([relativePath, contents]) => {
        const filePath = path.join(vaultPath, relativePath);

        await mkdir(path.dirname(filePath), { recursive: true });
        await writeFile(filePath, contents, "utf8");
      }),
    );

    await callback(vaultPath);
  } finally {
    await rm(vaultPath, { force: true, recursive: true });
  }
}

function runCli(
  args: string[],
  env: Record<string, string | undefined> = {},
) {
  return spawnSync("pnpm", ["vault:validate", "--", ...args], {
    cwd: process.cwd(),
    encoding: "utf8",
    env: buildEnv(env),
  });
}

function buildEnv(overrides: Record<string, string | undefined>) {
  const nextEnv: NodeJS.ProcessEnv = { ...process.env };

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete nextEnv[key];
      continue;
    }

    nextEnv[key] = value;
  }

  return nextEnv;
}

function createDocument(
  id: string,
  options: {
    type?: string;
    managedBy?: string;
    body?: string;
  } = {},
) {
  const type = options.type ?? "document";
  const managedBy = options.managedBy ?? "shared";

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    `type: ${type}`,
    "title: Test Document",
    "status: active",
    `managed_by: ${managedBy}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    options.body ?? "# Test Document\n",
  ].join("\n");
}

function parseFirstJson(output: string) {
  const start = output.indexOf("{");
  assert.notEqual(start, -1, "Expected JSON object in CLI stdout");

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < output.length; index += 1) {
    const char = output[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (char === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;

    if (depth === 0) {
      return JSON.parse(output.slice(start, index + 1));
    }
  }

  throw new Error("Could not parse JSON object from CLI stdout");
}

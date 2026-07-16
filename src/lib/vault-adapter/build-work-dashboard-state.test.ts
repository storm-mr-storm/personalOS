import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  buildAndWriteWorkDashboardState,
  buildWorkDashboardState,
} from "./build-work-dashboard-state";
import { VaultAdapterError } from "./errors";

const testNow = new Date("2026-07-14T15:00:00.000Z");
const fullTimePath = "03 Work/Full-Time Job.md";
const sideHustlePath = "03 Work/Side Hustle.md";
const meetingPath = "03 Work/Meeting Notes/Product Leadership Sync.md";
const documentPath = "03 Work/Documents/Q3 Product Roadmap.md";

test("parses a valid full-time profile", async () => {
  const result = await buildWorkFixture();

  assert.equal(result.state.work.fullTime.workType, "full-time");
  assert.equal(result.state.work.fullTime.title, "Senior Product Designer");
  assert.equal(result.fullTimeProfileSource, fullTimePath);
});

test("parses a valid side-hustle profile", async () => {
  const result = await buildWorkFixture();

  assert.equal(result.state.work.sideHustle.workType, "side-hustle");
  assert.equal(result.state.work.sideHustle.title, "Independent App");
  assert.equal(result.sideHustleProfileSource, sideHustlePath);
});

test("fails when a required profile is missing", async () => {
  await withFixtureVault(
    {
      [fullTimePath]: createWorkProfile("full-time"),
      [meetingPath]: createMeetingNote(),
      "00 System/Dashboard Configuration.md": createDashboardConfig(),
    },
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWorkDashboardState({ vaultPath, now: testNow }),
        "WORK_PROFILE_MISSING",
      );
    },
  );
});

test("fails on duplicate work types", async () => {
  await withFixtureVault(
    createBaseFiles({
      sideHustle: createWorkProfile("full-time", {
        id: "side-hustle",
        title: "Second Full-Time Profile",
      }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWorkDashboardState({ vaultPath, now: testNow }),
        "DUPLICATE_WORK_TYPE",
      );
    },
  );
});

test("parses Current Focus", async () => {
  const result = await buildWorkFixture({
    fullTime: createWorkProfile("full-time", {
      currentFocus: "Improve first-session activation.",
    }),
  });

  assert.equal(
    result.state.work.fullTime.currentFocus,
    "Improve first-session activation.",
  );
});

test("parses Active Priorities", async () => {
  const result = await buildWorkFixture({
    fullTime: createWorkProfile("full-time", {
      priorities: ["Review prototype", "Prepare readout"],
    }),
  });

  assert.deepEqual(result.state.work.fullTime.activePriorities, [
    "Review prototype",
    "Prepare readout",
  ]);
});

test("parses Risk", async () => {
  const result = await buildWorkFixture({
    sideHustle: createWorkProfile("side-hustle", {
      risk: "Scope may expand before validation.",
    }),
  });

  assert.equal(
    result.state.work.sideHustle.risk,
    "Scope may expand before validation.",
  );
});

test("parses Areas of Focus", async () => {
  const result = await buildWorkFixture();
  const [area] = result.state.work.fullTime.areasOfFocus;

  assert.equal(area.title, "Product Leadership");
  assert.deepEqual(area.tasks, [
    "Define Q3 roadmap",
    "Align with stakeholders",
    "Prioritize initiatives",
  ]);
  assert.match(area.id, /^work-area-[a-f0-9]{12}$/);
});

test("parses numeric progress", async () => {
  const result = await buildWorkFixture({
    fullTime: createWorkProfile("full-time", {
      areas: [
        createArea("Product Leadership", ["Define Q3 roadmap"], "65"),
      ],
    }),
  });

  assert.equal(result.state.work.fullTime.areasOfFocus[0].progress, 65);
});

test("fails on invalid progress", async () => {
  await withFixtureVault(
    createBaseFiles({
      fullTime: createWorkProfile("full-time", {
        areas: [
          createArea("Product Leadership", ["Define Q3 roadmap"], "65%"),
        ],
      }),
    }),
    async (vaultPath) => {
      await assertAdapterError(
        () => buildWorkDashboardState({ vaultPath, now: testNow }),
        "INVALID_WORK_AREA_PROGRESS",
      );
    },
  );
});

test("resolves Related Notes links", async () => {
  const result = await buildWorkFixture();

  assert.deepEqual(result.state.work.fullTime.relatedNotes, [
    {
      target: "03 Work/Meeting Notes/Product Leadership Sync",
      resolved: true,
      resolvedPath: meetingPath,
    },
  ]);
});

test("resolves split related meeting-note and document sections", async () => {
  const result = await buildWorkFixture({
    fullTime: createWorkProfile("full-time", {
      relatedSections: [
        "## Related Meeting Notes",
        "- [[03 Work/Meeting Notes/Product Leadership Sync]]",
        "",
        "## Related Documents",
        "- [[03 Work/Documents/Q3 Product Roadmap]]",
      ],
    }),
  });

  assert.deepEqual(
    result.state.work.fullTime.relatedNotes.map((link) => link.resolvedPath),
    [meetingPath, documentPath],
  );
});

test("includes recent meeting notes", async () => {
  const result = await buildWorkFixture();

  assert.equal(
    result.state.work.recentFiles.some((file) => file.fileType === "meeting-note"),
    true,
  );
});

test("includes recent documents", async () => {
  const result = await buildWorkFixture();

  assert.equal(
    result.state.work.recentFiles.some((file) => file.fileType === "document"),
    true,
  );
});

test("sorts recent files by updated_at", async () => {
  const result = await buildWorkFixture({
    extraFiles: {
      "03 Work/Documents/Later.md": createDocument({
        id: "later-document",
        title: "Later Document",
        updatedAt: "2026-07-15T08:00:00-07:00",
      }),
    },
  });

  assert.equal(result.state.work.recentFiles[0].title, "Later Document");
});

test("applies the recent-file limit", async () => {
  const result = await buildWorkFixture({
    config: createDashboardConfig(1),
    extraFiles: {
      "03 Work/Documents/Later.md": createDocument({
        id: "later-document",
        title: "Later Document",
        updatedAt: "2026-07-15T08:00:00-07:00",
      }),
    },
  });

  assert.equal(result.state.work.recentFiles.length, 1);
});

test("uses timestamp fallback with a warning", async () => {
  const result = await buildWorkFixture({
    extraFiles: {
      "03 Work/Documents/Missing Timestamp.md": createDocument({
        id: "missing-timestamp",
        title: "Missing Timestamp",
        updatedAt: null,
      }),
    },
  });

  assert.equal(
    result.state.warnings.some(
      (warning) => warning.code === "RECENT_FILE_TIMESTAMP_FALLBACK",
    ),
    true,
  );
});

test("generated JSON contains no absolute vault path", async () => {
  await withFixtureVault(createBaseFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "work-dashboard-state.json");
    await buildAndWriteWorkDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const generated = await readFile(outputPath, "utf8");

    assert.equal(generated.includes(vaultPath), false);
    assert.equal(/(?:\/Users\/|\/home\/|[A-Za-z]:\\|file:\/\/)/.test(generated), false);
  });
});

test("preserves previous output after failure", async () => {
  await withFixtureVault(createBaseFiles(), async (vaultPath, outputDirectory) => {
    const outputPath = path.join(outputDirectory, "work-dashboard-state.json");

    await buildAndWriteWorkDashboardState({
      vaultPath,
      outputPath,
      now: testNow,
    });

    const before = await readFile(outputPath, "utf8");

    await writeFixtureFile(
      vaultPath,
      fullTimePath,
      createWorkProfile("full-time", {
        areas: [
          createArea("Product Leadership", ["Define Q3 roadmap"], "120"),
        ],
      }),
    );

    await assertAdapterError(
      () =>
        buildAndWriteWorkDashboardState({
          vaultPath,
          outputPath,
          now: testNow,
        }),
      "INVALID_WORK_AREA_PROGRESS",
    );

    const after = await readFile(outputPath, "utf8");

    assert.equal(after, before);
  });
});

async function buildWorkFixture(
  options: Parameters<typeof createBaseFiles>[0] = {},
) {
  let result: Awaited<ReturnType<typeof buildWorkDashboardState>> | undefined;

  await withFixtureVault(createBaseFiles(options), async (vaultPath) => {
    result = await buildWorkDashboardState({ vaultPath, now: testNow });
  });

  if (!result) throw new Error("Fixture callback did not build Work state");

  return result;
}

async function assertAdapterError(
  callback: () => Promise<unknown>,
  code: string,
) {
  await assert.rejects(
    callback,
    (error) => error instanceof VaultAdapterError && error.code === code,
  );
}

async function withFixtureVault(
  files: Record<string, string>,
  callback: (vaultPath: string, outputDirectory: string) => Promise<void>,
) {
  const root = await mkdtemp(path.join(tmpdir(), "vault-work-adapter-"));
  const vaultPath = path.join(root, "vault");
  const outputDirectory = path.join(root, "generated");

  try {
    await mkdir(vaultPath, { recursive: true });
    await Promise.all(
      Object.entries(files).map(([relativePath, contents]) =>
        writeFixtureFile(vaultPath, relativePath, contents),
      ),
    );
    await callback(vaultPath, outputDirectory);
  } finally {
    await rm(root, { force: true, recursive: true });
  }
}

async function writeFixtureFile(
  vaultPath: string,
  relativePath: string,
  contents: string,
) {
  const filePath = path.join(vaultPath, relativePath);

  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, contents, "utf8");
}

function createBaseFiles(
  options: {
    fullTime?: string;
    sideHustle?: string;
    config?: string;
    extraFiles?: Record<string, string>;
  } = {},
) {
  return {
    [fullTimePath]: options.fullTime ?? createWorkProfile("full-time"),
    [sideHustlePath]: options.sideHustle ?? createWorkProfile("side-hustle"),
    [meetingPath]: createMeetingNote(),
    [documentPath]: createDocument({
      id: "q3-product-roadmap",
      title: "Q3 Product Roadmap",
      updatedAt: "2026-07-13T15:00:00-07:00",
    }),
    "00 System/Dashboard Configuration.md":
      options.config ?? createDashboardConfig(),
    ...options.extraFiles,
  };
}

function createWorkProfile(
  workType: "full-time" | "side-hustle",
  options: {
    id?: string;
    title?: string;
    currentFocus?: string;
    priorities?: string[];
    risk?: string;
    areas?: string[];
    relatedSections?: string[];
  } = {},
) {
  const isFullTime = workType === "full-time";
  const id = options.id ?? (isFullTime ? "full-time-job" : "side-hustle");
  const title =
    options.title ?? (isFullTime ? "Senior Product Designer" : "Independent App");
  const profileKind = isFullTime ? "full_time" : "side_hustle";

  return [
    "---",
    "schema_version: 1",
    `id: ${id}`,
    "type: work-profile",
    `title: ${title}`,
    "status: active",
    "managed_by: shared",
    `profile_kind: ${profileKind}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T13:32:00-07:00",
    "---",
    `# ${title}`,
    "",
    "## Current Focus",
    options.currentFocus ?? "Improve onboarding.",
    "",
    "## Next Milestone",
    "Present validated direction.",
    "",
    "## Active Priorities",
    ...(options.priorities ?? [
      "Review prototype",
      "Prepare readout",
      "Align with engineering",
    ]).map((priority) => `- ${priority}`),
    "",
    "## Risk",
    options.risk ?? "Engineering estimates may affect rollout.",
    "",
    "## Areas of Focus",
    ...(options.areas ?? [
      createArea("Product Leadership", [
        "Define Q3 roadmap",
        "Align with stakeholders",
        "Prioritize initiatives",
      ], "65"),
      createArea("User Experience", ["Research user needs"], "50"),
    ]),
    "",
    ...(options.relatedSections ?? [
      "## Related Notes",
      "- [[03 Work/Meeting Notes/Product Leadership Sync]]",
    ]),
  ].join("\n");
}

function createArea(title: string, tasks: string[], progress: string) {
  return [
    `### ${title}`,
    "",
    ...tasks.map((task) => `- ${task}`),
    "",
    `Progress: ${progress}`,
  ].join("\n");
}

function createMeetingNote() {
  return [
    "---",
    "schema_version: 1",
    "id: product-leadership-sync",
    "type: meeting-note",
    "title: Product Leadership Sync",
    "status: active",
    "managed_by: shared",
    "meeting_date: 2026-07-14",
    "related_work: full-time-job",
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T09:30:00-07:00",
    "---",
    "# Product Leadership Sync",
    "",
    "## Summary",
    "Discussed roadmap.",
    "",
    "## Decisions",
    "- Focus on activation.",
    "",
    "## Action Items",
    "- [ ] Review prototype",
    "",
    "## Open Questions",
    "- What should ship first?",
    "",
    "## Related Files",
    "- [[03 Work/Full-Time Job]]",
  ].join("\n");
}

function createDocument(options: {
  id: string;
  title: string;
  updatedAt: string | null;
}) {
  return [
    "---",
    "schema_version: 1",
    `id: ${options.id}`,
    "type: document",
    `title: ${options.title}`,
    "status: active",
    "managed_by: shared",
    "document_category: roadmap",
    "related_work: full-time-job",
    "created_at: 2026-07-14",
    ...(options.updatedAt ? [`updated_at: ${options.updatedAt}`] : []),
    "---",
    `# ${options.title}`,
    "",
    "## Summary",
    "A fictional document.",
  ].join("\n");
}

function createDashboardConfig(limit = 3) {
  return [
    "---",
    "schema_version: 1",
    "id: dashboard-configuration",
    "type: dashboard-config",
    "title: Dashboard Configuration",
    "status: active",
    "managed_by: human",
    `recent_document_limit: ${limit}`,
    "created_at: 2026-07-14",
    "updated_at: 2026-07-14T07:00:00-07:00",
    "---",
    "# Dashboard Configuration",
  ].join("\n");
}

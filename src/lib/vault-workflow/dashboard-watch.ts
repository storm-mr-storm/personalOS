import {
  existsSync,
  readdirSync,
  watch,
  type FSWatcher,
} from "node:fs";
import path from "node:path";

import {
  formatDashboardSyncFailure,
  formatDashboardSyncSuccess,
  normalizeDashboardSyncError,
  syncDashboardData,
  type DashboardSyncScope,
  type SyncDashboardDataResult,
} from "./dashboard-sync";

export interface DebouncedDashboardSyncOptions {
  debounceMs: number;
  sync: (
    scopes: DashboardSyncScope[],
  ) => Promise<SyncDashboardDataResult | void>;
  onStart?: (scopes: DashboardSyncScope[]) => void;
  onSuccess?: (
    result: SyncDashboardDataResult | void,
    scopes: DashboardSyncScope[],
  ) => void;
  onFailure?: (error: unknown, scopes: DashboardSyncScope[]) => void;
}

export interface DashboardWatchOptions {
  vaultPath: string;
  date?: string;
  debounceMs?: number;
  outputDirectory?: string;
  sync?: (
    scopes: DashboardSyncScope[],
  ) => Promise<SyncDashboardDataResult | void>;
  onStart?: (scopes: DashboardSyncScope[]) => void;
  onSuccess?: (
    result: SyncDashboardDataResult | void,
    scopes: DashboardSyncScope[],
  ) => void;
  onFailure?: (error: unknown, scopes: DashboardSyncScope[]) => void;
}

export interface DashboardWatchController {
  watchedPaths: string[];
  trigger: (scopes?: DashboardSyncScope[] | string) => void;
  close: () => void;
}

export function getDashboardSyncScopesForPath(
  vaultPath: string,
  filePath: string,
): DashboardSyncScope[] {
  const relativePath = toPosixPath(
    path.relative(path.resolve(vaultPath), path.resolve(filePath)),
  );

  if (!relativePath || relativePath.startsWith("..")) return [];
  if (relativePath.split("/").some((segment) => segment.startsWith("."))) {
    return [];
  }
  if (path.extname(relativePath).toLowerCase() !== ".md") return [];

  if (relativePath === "00 System/Dashboard Configuration.md") {
    return ["today", "work", "fitness", "goals", "finance"];
  }

  if (relativePath.startsWith("02 Daily/")) return ["today"];
  if (relativePath.startsWith("03 Work/")) return ["work"];
  if (relativePath.startsWith("04 Fitness/")) return ["fitness"];
  if (relativePath.startsWith("05 Finance/")) return ["finance"];
  if (relativePath.startsWith("06 Goals/Quarterly/")) return ["goals"];
  if (relativePath.startsWith("06 Goals/Life/")) return ["goals"];

  return [];
}

export function createDebouncedDashboardSync(
  options: DebouncedDashboardSyncOptions,
) {
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  let pendingScopes = new Set<DashboardSyncScope>();

  async function run() {
    if (running) return;

    const scopes = normalizeScopes([...pendingScopes]);
    pendingScopes = new Set();

    if (scopes.length === 0) return;

    running = true;
    options.onStart?.(scopes);

    try {
      const result = await options.sync(scopes);
      options.onSuccess?.(result, scopes);
    } catch (error) {
      options.onFailure?.(error, scopes);
    } finally {
      running = false;

      if (pendingScopes.size > 0) schedule();
    }
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void run();
    }, options.debounceMs);
  }

  function trigger(
    scopes: DashboardSyncScope[] = [
      "today",
      "work",
      "fitness",
      "goals",
      "finance",
    ],
  ) {
    for (const scope of scopes) {
      pendingScopes.add(scope);
    }

    if (!running) schedule();
  }

  return {
    trigger,
    flush: run,
    close() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      pendingScopes = new Set();
    },
  };
}

export function watchDashboardSources(
  options: DashboardWatchOptions,
): DashboardWatchController {
  const vaultPath = path.resolve(options.vaultPath);
  const watchedPaths = getDashboardWatchDirectories(vaultPath);
  const debouncedSync = createDebouncedDashboardSync({
    debounceMs: options.debounceMs ?? 300,
    sync:
      options.sync ??
      ((scopes) =>
        syncDashboardData({
          vaultPath,
          date: options.date,
          outputDirectory: options.outputDirectory,
          scopes,
        })),
    onStart: options.onStart,
    onSuccess: options.onSuccess,
    onFailure: options.onFailure,
  });
  const watchers: FSWatcher[] = [];

  for (const watchPath of watchedPaths) {
    watchers.push(
      watch(watchPath, (_eventType, filename) => {
        const scopes = filename
          ? getDashboardSyncScopesForPath(
              vaultPath,
              path.join(watchPath, filename.toString()),
            )
          : getDashboardSyncScopesForDirectory(vaultPath, watchPath);

        if (scopes.length > 0) {
          debouncedSync.trigger(scopes);
        }
      }),
    );
  }

  return {
    watchedPaths,
    trigger(scopes?: DashboardSyncScope[] | string) {
      debouncedSync.trigger(parseTriggerScopes(scopes));
    },
    close() {
      debouncedSync.close();
      for (const watcher of watchers) {
        watcher.close();
      }
    },
  };
}

export function getDashboardWatchDirectories(vaultPath: string) {
  return [
    path.join(vaultPath, "02 Daily"),
    path.join(vaultPath, "02 Daily", "Weeks"),
    path.join(vaultPath, "00 System"),
    ...getExistingDirectoriesRecursively(path.join(vaultPath, "03 Work")),
    ...getExistingDirectoriesRecursively(path.join(vaultPath, "04 Fitness")),
    ...getExistingDirectoriesRecursively(path.join(vaultPath, "05 Finance")),
    ...getExistingDirectoriesRecursively(
      path.join(vaultPath, "06 Goals", "Quarterly"),
    ),
    ...getExistingDirectoriesRecursively(path.join(vaultPath, "06 Goals", "Life")),
  ].filter((watchPath, index, paths) => {
    if (!existsSync(watchPath)) return false;
    return paths.indexOf(watchPath) === index;
  });
}

export function createDefaultDashboardWatchHandlers() {
  return {
    onStart(scopes: DashboardSyncScope[]) {
      console.log(
        `[vault:watch:dashboard] rebuilding ${formatScopeList(scopes)} data...`,
      );
    },
    onSuccess(
      result: SyncDashboardDataResult | void,
      scopes: DashboardSyncScope[],
    ) {
      if (result) {
        console.log(formatDashboardSyncSuccess(result));
        return;
      }

      console.log(
        `[vault:watch:dashboard] ${formatScopeList(scopes)} rebuild complete.`,
      );
    },
    onFailure(error: unknown) {
      console.error(
        formatDashboardSyncFailure(normalizeDashboardSyncError(error)),
      );
      console.error("[vault:watch:dashboard] keeping the last valid output.");
    },
  };
}

function getDashboardSyncScopesForDirectory(
  vaultPath: string,
  directoryPath: string,
): DashboardSyncScope[] {
  const relativePath = toPosixPath(
    path.relative(path.resolve(vaultPath), path.resolve(directoryPath)),
  );

  if (relativePath === "00 System") {
    return ["today", "work", "fitness", "goals", "finance"];
  }
  if (relativePath === "02 Daily" || relativePath.startsWith("02 Daily/")) {
    return ["today"];
  }
  if (relativePath === "03 Work" || relativePath.startsWith("03 Work/")) {
    return ["work"];
  }
  if (
    relativePath === "04 Fitness" ||
    relativePath.startsWith("04 Fitness/")
  ) {
    return ["fitness"];
  }
  if (
    relativePath === "05 Finance" ||
    relativePath.startsWith("05 Finance/")
  ) {
    return ["finance"];
  }
  if (
    relativePath === "06 Goals/Quarterly" ||
    relativePath.startsWith("06 Goals/Quarterly/")
  ) {
    return ["goals"];
  }
  if (
    relativePath === "06 Goals/Life" ||
    relativePath.startsWith("06 Goals/Life/")
  ) {
    return ["goals"];
  }

  return [];
}

function getExistingDirectoriesRecursively(root: string) {
  const directories: string[] = [];

  if (!existsSync(root)) return directories;

  function walk(directory: string) {
    directories.push(directory);

    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      walk(path.join(directory, entry.name));
    }
  }

  walk(root);

  return directories;
}

function parseTriggerScopes(scopes: DashboardSyncScope[] | string | undefined) {
  if (typeof scopes === "string") {
    return [
      "today",
      "work",
      "fitness",
      "goals",
      "finance",
    ] as DashboardSyncScope[];
  }

  return normalizeScopes(
    scopes ?? ["today", "work", "fitness", "goals", "finance"],
  );
}

function normalizeScopes(scopes: DashboardSyncScope[]) {
  const unique = new Set(scopes);
  const normalized: DashboardSyncScope[] = [];

  if (unique.has("today")) normalized.push("today");
  if (unique.has("work")) normalized.push("work");
  if (unique.has("fitness")) normalized.push("fitness");
  if (unique.has("goals")) normalized.push("goals");
  if (unique.has("finance")) normalized.push("finance");

  return normalized;
}

function formatScopeList(scopes: DashboardSyncScope[]) {
  if (scopes.length <= 1) return scopes.join("");
  if (scopes.length === 2) return scopes.join(" and ");

  return `${scopes.slice(0, -1).join(", ")}, and ${scopes.at(-1)}`;
}

function toPosixPath(value: string) {
  return value.split(path.sep).join("/");
}

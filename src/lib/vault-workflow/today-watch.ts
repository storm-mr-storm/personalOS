import { existsSync, watch, type FSWatcher } from "node:fs";
import path from "node:path";

import {
  formatTodaySyncFailure,
  formatTodaySyncSuccess,
  normalizeTodaySyncError,
  syncTodayData,
  type SyncTodayDataResult,
} from "./today-sync";

export interface DebouncedTodaySyncOptions {
  debounceMs: number;
  sync: () => Promise<SyncTodayDataResult | void>;
  onStart?: () => void;
  onSuccess?: (result: SyncTodayDataResult | void) => void;
  onFailure?: (error: unknown) => void;
}

export interface TodayWatchOptions {
  vaultPath: string;
  date?: string;
  debounceMs?: number;
  outputDirectory?: string;
  sync?: () => Promise<SyncTodayDataResult | void>;
  onStart?: () => void;
  onSuccess?: (result: SyncTodayDataResult | void) => void;
  onFailure?: (error: unknown) => void;
}

export interface TodayWatchController {
  watchedPaths: string[];
  trigger: (reason?: string) => void;
  close: () => void;
}

export function isRelevantTodaySourcePath(vaultPath: string, filePath: string) {
  const relativePath = toPosixPath(
    path.relative(path.resolve(vaultPath), path.resolve(filePath)),
  );

  if (!relativePath || relativePath.startsWith("..")) return false;
  if ((relativePath.split("/").pop() ?? "").startsWith(".")) return false;
  if (path.extname(relativePath).toLowerCase() !== ".md") return false;

  return (
    relativePath.startsWith("02 Daily/") ||
    relativePath === "00 System/Dashboard Configuration.md"
  );
}

export function createDebouncedTodaySync(
  options: DebouncedTodaySyncOptions,
) {
  let timer: NodeJS.Timeout | undefined;
  let running = false;
  let queued = false;

  async function run() {
    if (running) {
      queued = true;
      return;
    }

    running = true;
    options.onStart?.();

    try {
      const result = await options.sync();
      options.onSuccess?.(result);
    } catch (error) {
      options.onFailure?.(error);
    } finally {
      running = false;

      if (queued) {
        queued = false;
        schedule();
      }
    }
  }

  function schedule() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void run();
    }, options.debounceMs);
  }

  return {
    trigger: schedule,
    flush: run,
    close() {
      if (timer) clearTimeout(timer);
      timer = undefined;
      queued = false;
    },
  };
}

export function watchTodaySources(
  options: TodayWatchOptions,
): TodayWatchController {
  const vaultPath = path.resolve(options.vaultPath);
  const watchedPaths = getWatchDirectories(vaultPath);
  const debouncedSync = createDebouncedTodaySync({
    debounceMs: options.debounceMs ?? 300,
    sync:
      options.sync ??
      (() =>
        syncTodayData({
          vaultPath,
          date: options.date,
          outputDirectory: options.outputDirectory,
        })),
    onStart: options.onStart,
    onSuccess: options.onSuccess,
    onFailure: options.onFailure,
  });
  const watchers: FSWatcher[] = [];

  for (const watchPath of watchedPaths) {
    watchers.push(
      watch(watchPath, (_eventType, filename) => {
        if (!filename) {
          debouncedSync.trigger();
          return;
        }

        const changedPath = path.join(watchPath, filename.toString());

        if (isRelevantTodaySourcePath(vaultPath, changedPath)) {
          debouncedSync.trigger();
        }
      }),
    );
  }

  return {
    watchedPaths,
    trigger: debouncedSync.trigger,
    close() {
      debouncedSync.close();
      for (const watcher of watchers) {
        watcher.close();
      }
    },
  };
}

export function getWatchDirectories(vaultPath: string) {
  return [
    path.join(vaultPath, "02 Daily"),
    path.join(vaultPath, "02 Daily", "Weeks"),
    path.join(vaultPath, "00 System"),
  ].filter((watchPath, index, paths) => {
    if (!existsSync(watchPath)) return false;
    return paths.indexOf(watchPath) === index;
  });
}

export function createDefaultWatchHandlers() {
  return {
    onStart() {
      console.log("[vault:watch:today] rebuilding Today data...");
    },
    onSuccess(result: SyncTodayDataResult | void) {
      if (result) {
        console.log(formatTodaySyncSuccess(result));
        return;
      }

      console.log("[vault:watch:today] rebuild complete.");
    },
    onFailure(error: unknown) {
      console.error(formatTodaySyncFailure(normalizeTodaySyncError(error)));
      console.error("[vault:watch:today] keeping the last valid output.");
    },
  };
}

function toPosixPath(value: string) {
  return value.split(path.sep).join("/");
}

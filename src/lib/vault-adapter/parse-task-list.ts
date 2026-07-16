import type { DailyTask } from "./types";
import type { SectionLine } from "./parse-section";
import { parseCheckboxList } from "./parse-checkbox-list";

export function parseTaskList(options: {
  lines: SectionLine[];
  dailyId: string;
  category: DailyTask["category"];
  sourceFile: string;
}) {
  const result = parseCheckboxList({
    lines: options.lines,
    sourceId: `${options.dailyId}|${options.category}`,
    sourceFile: options.sourceFile,
    idPrefix: "task",
    duplicateWarningCode: "DUPLICATE_TASK_TITLE",
    duplicateWarningLabel: `${options.category} task`,
  });

  return {
    tasks: result.items.map((item) => ({
      ...item,
      category: options.category,
    })),
    warnings: result.warnings,
  };
}

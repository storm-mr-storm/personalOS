import { access, stat } from "node:fs/promises";
import path from "node:path";

import {
  getNumberFrontmatterValue,
  getStringFrontmatterValue,
} from "@/lib/vault-validation/frontmatter";
import { validateFile } from "@/lib/vault-validation/validate-file";
import type {
  ValidationCode,
  ValidationFinding,
  VaultFileInspection,
} from "@/lib/vault-validation/types";

import { VaultAdapterError } from "./errors";
import { parseCheckboxList } from "./parse-checkbox-list";
import {
  getLiveSectionLines,
  getSectionText,
  type SectionLine,
} from "./parse-section";
import { writeGeneratedState } from "./write-generated-state";
import type {
  AdapterWarning,
  BuildAndWriteFitnessDashboardStateOptions,
  BuildAndWriteFitnessDashboardStateResult,
  BuildFitnessDashboardStateOptions,
  FitnessDashboardBuildResult,
  FitnessDashboardOutput,
  NutritionMetric,
  NutritionState,
  NutritionTask,
  WorkoutPlan,
  WorkoutStep,
} from "./types";

const workoutFile = "04 Fitness/Current Workout.md";
const nutritionFile = "04 Fitness/Nutrition.md";
const approvedManagedBy = new Set([
  "human",
  "agent",
  "shared",
  "integration",
  "derived",
]);
const statusPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const metricDefinitions = [
  {
    id: "water",
    label: "Water",
    currentField: "water_current_oz",
    goalField: "water_goal_oz",
    unit: "oz",
  },
  {
    id: "protein",
    label: "Protein",
    currentField: "protein_current_g",
    goalField: "protein_goal_g",
    unit: "g",
  },
  {
    id: "calories",
    label: "Calories",
    currentField: "calories_current",
    goalField: "calories_goal",
    unit: "calories",
  },
  {
    id: "steps",
    label: "Steps",
    currentField: "steps_current",
    goalField: "steps_goal",
    unit: "steps",
  },
] as const;

export async function buildFitnessDashboardState(
  options: BuildFitnessDashboardStateOptions,
): Promise<FitnessDashboardBuildResult> {
  const vaultPath = path.resolve(options.vaultPath);

  await assertReadableDirectory(vaultPath);

  const [workoutInspection, nutritionInspection] = await Promise.all([
    inspectRequiredFitnessFile({
      vaultPath,
      relativePath: workoutFile,
      expectedType: "workout-plan",
      errorCode: "WORKOUT_SOURCE_MISSING",
    }),
    inspectRequiredFitnessFile({
      vaultPath,
      relativePath: nutritionFile,
      expectedType: "nutrition",
      errorCode: "NUTRITION_SOURCE_MISSING",
    }),
  ]);
  const workout = parseWorkoutPlan(workoutInspection);
  const nutrition = parseNutritionState(nutritionInspection);
  const state: FitnessDashboardOutput = {
    schemaVersion: 1,
    generatedAt: (options.now ?? new Date()).toISOString(),
    source: {
      type: "obsidian",
      workout: {
        relativeFile: workoutInspection.relativePath,
        sourceId: workout.id,
        sourceUpdatedAt: workout.updatedAt,
      },
      nutrition: {
        relativeFile: nutritionInspection.relativePath,
        sourceId: nutrition.id,
        sourceUpdatedAt: nutrition.updatedAt,
      },
    },
    warnings: sortWarnings([
      ...validationWarnings(workoutInspection),
      ...validationWarnings(nutritionInspection),
      ...workoutWarnings(workoutInspection, workout),
      ...nutritionWarnings(nutritionInspection, nutrition),
    ]),
    fitness: {
      workout,
      nutrition,
    },
  };

  return {
    workoutSourceFile: workoutInspection.relativePath,
    nutritionSourceFile: nutritionInspection.relativePath,
    state,
  };
}

export async function buildAndWriteFitnessDashboardState(
  options: BuildAndWriteFitnessDashboardStateOptions,
): Promise<BuildAndWriteFitnessDashboardStateResult> {
  const vaultPath = path.resolve(options.vaultPath);
  const outputPath = path.resolve(options.outputPath);

  if (isPathInside(outputPath, vaultPath)) {
    throw new VaultAdapterError(
      "OUTPUT_INSIDE_VAULT",
      "Generated dashboard state must not be written inside the Obsidian vault",
      { exitCode: 2 },
    );
  }

  const result = await buildFitnessDashboardState({ ...options, vaultPath });

  await writeGeneratedState(outputPath, result.state);

  return {
    ...result,
    outputPath,
  };
}

async function inspectRequiredFitnessFile(options: {
  vaultPath: string;
  relativePath: string;
  expectedType: string;
  errorCode: string;
}) {
  const filePath = path.join(options.vaultPath, options.relativePath);

  try {
    await access(filePath);
  } catch {
    throw new VaultAdapterError(
      options.errorCode,
      `Required Fitness source file is missing: ${options.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_FIELD",
            message: "Required Fitness source file is missing",
            file: options.relativePath,
          },
        ],
      },
    );
  }

  const inspection = await validateFile(options.vaultPath, filePath);
  const errors = [
    ...inspection.findings.filter((finding) => finding.severity === "error"),
    ...validateFitnessFrontmatter(inspection, options.expectedType),
  ];

  if (errors.length > 0) {
    throw new VaultAdapterError(
      "FITNESS_SOURCE_VALIDATION_FAILED",
      `Fitness source has validation errors: ${options.relativePath}`,
      { findings: errors },
    );
  }

  return inspection;
}

function validateFitnessFrontmatter(
  inspection: VaultFileInspection,
  expectedType: string,
): ValidationFinding[] {
  const findings: ValidationFinding[] = [];

  if (inspection.type !== expectedType) {
    findings.push(createFieldFinding(inspection, "type", {
      code: "INVALID_CONTENT_TYPE",
      message: `Expected ${expectedType} but found ${inspection.type ?? "missing type"}`,
    }));
  }

  requireStringField(inspection, findings, "id");
  requireStringField(inspection, findings, "title");
  validateDateField(inspection, findings, "date");
  validateStatusField(inspection, findings);
  validateManagedByField(inspection, findings);
  validateTimestampField(inspection, findings, "updated_at");

  if (expectedType === "workout-plan") {
    const duration = getNumberFrontmatterValue(
      inspection.frontmatter,
      "duration_minutes",
    );
    const equipment = inspection.frontmatter.equipment;

    if (duration === undefined || duration <= 0) {
      findings.push(createFieldFinding(inspection, "duration_minutes", {
        code: "INVALID_FIELD",
        message: "duration_minutes must be a positive number",
      }));
    }

    if (
      !Array.isArray(equipment) ||
      !equipment.every((item) => typeof item === "string")
    ) {
      findings.push(createFieldFinding(inspection, "equipment", {
        code: "INVALID_FIELD",
        message: "equipment must be an array of strings",
      }));
    }

    requireStringField(inspection, findings, "intensity");
  }

  if (expectedType === "nutrition") {
    validateNutritionMetricFields(inspection, findings);
  }

  return findings;
}

function parseWorkoutPlan(inspection: VaultFileInspection): WorkoutPlan {
  const checkboxResult = parseCheckboxList({
    lines: getWorkoutStepLines(inspection),
    sourceId: getRequiredString(inspection, "id"),
    sourceFile: inspection.relativePath,
    idPrefix: "workout-step",
    duplicateWarningCode: "DUPLICATE_WORKOUT_STEP_TITLE",
    duplicateWarningLabel: "workout step",
  });
  const steps = checkboxResult.items.map(
    (step, index) =>
      ({
        ...step,
        order: index + 1,
      }) satisfies WorkoutStep,
  );
  const totalSteps = steps.length;
  const completedSteps = steps.filter((step) => step.completed).length;

  if (totalSteps === 0) {
    throw new VaultAdapterError(
      "WORKOUT_STEPS_MISSING",
      `Workout plan must contain at least one checkbox step: ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_CHECKBOX",
            message: "Workout plan must contain at least one checkbox step",
            file: inspection.relativePath,
          },
        ],
      },
    );
  }

  return {
    id: getRequiredString(inspection, "id"),
    title: getRequiredString(inspection, "title"),
    date: getRequiredRawValue(inspection, "date"),
    status: getRequiredString(inspection, "status"),
    managedBy: getRequiredString(inspection, "managed_by"),
    durationMinutes: getRequiredNumber(inspection, "duration_minutes"),
    equipment: getRequiredStringArray(inspection, "equipment"),
    intensity: getRequiredString(inspection, "intensity"),
    steps,
    completedSteps,
    totalSteps,
    progress: calculateProgress(completedSteps, totalSteps),
    notes: getSectionText(inspection.markdown, "Notes"),
    modifications: getSectionText(inspection.markdown, "Modifications"),
    completionSummary: getSectionText(inspection.markdown, "Completion Summary"),
    updatedAt: getRequiredRawValue(inspection, "updated_at"),
    sourceFile: inspection.relativePath,
  };
}

function parseNutritionState(inspection: VaultFileInspection): NutritionState {
  const checkboxResult = parseCheckboxList({
    lines: getNutritionTaskLines(inspection),
    sourceId: getRequiredString(inspection, "id"),
    sourceFile: inspection.relativePath,
    idPrefix: "nutrition-task",
    duplicateWarningCode: "DUPLICATE_NUTRITION_TASK_TITLE",
    duplicateWarningLabel: "nutrition task",
  });
  const tasks = checkboxResult.items.map(
    (task, index) =>
      ({
        ...task,
        order: index + 1,
      }) satisfies NutritionTask,
  );
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((task) => task.completed).length;

  if (totalTasks === 0) {
    throw new VaultAdapterError(
      "NUTRITION_TASKS_MISSING",
      `Nutrition source must contain at least one task checkbox: ${inspection.relativePath}`,
      {
        findings: [
          {
            severity: "error",
            code: "MISSING_CHECKBOX",
            message: "Nutrition source must contain at least one task checkbox",
            file: inspection.relativePath,
          },
        ],
      },
    );
  }

  return {
    id: getRequiredString(inspection, "id"),
    title: getRequiredString(inspection, "title"),
    date: getRequiredRawValue(inspection, "date"),
    status: getRequiredString(inspection, "status"),
    managedBy: getRequiredString(inspection, "managed_by"),
    tasks,
    completedTasks,
    totalTasks,
    taskProgress: calculateProgress(completedTasks, totalTasks),
    metrics: parseNutritionMetrics(inspection),
    weightTrend: getStringFrontmatterValue(inspection.frontmatter, "weight_trend") ?? "",
    updatedAt: getRequiredRawValue(inspection, "updated_at"),
    sourceFile: inspection.relativePath,
  };
}

function parseNutritionMetrics(inspection: VaultFileInspection) {
  const metrics: NutritionMetric[] = [];

  for (const definition of metricDefinitions) {
    const current = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.currentField,
    );
    const goal = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.goalField,
    );

    if (current === undefined || goal === undefined) continue;

    metrics.push({
      id: definition.id,
      label: definition.label,
      current,
      goal,
      unit: definition.unit,
      progress: calculateProgress(current, goal),
      displayValue: `${formatMetricNumber(current)} ${definition.unit} / ${formatMetricNumber(goal)} ${definition.unit}`,
    });
  }

  return metrics;
}

function validateNutritionMetricFields(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  for (const definition of metricDefinitions) {
    const current = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.currentField,
    );
    const goal = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.goalField,
    );

    if (current !== undefined && current < 0) {
      findings.push(createFieldFinding(inspection, definition.currentField, {
        code: "INVALID_FIELD",
        message: `${definition.currentField} must be zero or greater`,
      }));
    }

    if (goal !== undefined && goal <= 0) {
      findings.push(createFieldFinding(inspection, definition.goalField, {
        code: "INVALID_FIELD",
        message: `${definition.goalField} must be greater than zero`,
      }));
    }
  }
}

function workoutWarnings(
  inspection: VaultFileInspection,
  workout: WorkoutPlan,
): AdapterWarning[] {
  const duplicateWarnings = parseCheckboxList({
    lines: getWorkoutStepLines(inspection),
    sourceId: workout.id,
    sourceFile: inspection.relativePath,
    idPrefix: "workout-step",
    duplicateWarningCode: "DUPLICATE_WORKOUT_STEP_TITLE",
    duplicateWarningLabel: "workout step",
  }).warnings;

  return duplicateWarnings;
}

function nutritionWarnings(
  inspection: VaultFileInspection,
  nutrition: NutritionState,
): AdapterWarning[] {
  return [
    ...parseCheckboxList({
      lines: getNutritionTaskLines(inspection),
      sourceId: nutrition.id,
      sourceFile: inspection.relativePath,
      idPrefix: "nutrition-task",
      duplicateWarningCode: "DUPLICATE_NUTRITION_TASK_TITLE",
      duplicateWarningLabel: "nutrition task",
    }).warnings,
    ...getMetricGoalWarnings(inspection),
    ...getMetricMarkdownDisagreementWarnings(inspection),
  ];
}

function getMetricGoalWarnings(inspection: VaultFileInspection): AdapterWarning[] {
  const warnings: AdapterWarning[] = [];

  for (const definition of metricDefinitions) {
    const current = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.currentField,
    );
    const goal = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.goalField,
    );

    if (current !== undefined && goal !== undefined && current > goal) {
      warnings.push({
        code: "NUTRITION_METRIC_EXCEEDS_GOAL",
        message: `${definition.label} current value exceeds its goal; frontmatter value was preserved`,
        file: inspection.relativePath,
        field: definition.currentField,
      });
    }
  }

  return warnings;
}

function getMetricMarkdownDisagreementWarnings(
  inspection: VaultFileInspection,
): AdapterWarning[] {
  const metricsText = getSectionText(inspection.markdown, "Metrics");
  const warnings: AdapterWarning[] = [];

  for (const definition of metricDefinitions) {
    const line = metricsText
      .split(/\r?\n/)
      .find((candidate) =>
        candidate.toLowerCase().includes(definition.label.toLowerCase()),
      );

    if (!line) continue;

    const values = extractNumbers(line);
    const current = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.currentField,
    );
    const goal = getNumberFrontmatterValue(
      inspection.frontmatter,
      definition.goalField,
    );

    if (
      values.length >= 2 &&
      current !== undefined &&
      goal !== undefined &&
      (values[0] !== current || values[1] !== goal)
    ) {
      warnings.push({
        code: "NUTRITION_METRIC_MARKDOWN_MISMATCH",
        message: `${definition.label} Metrics section appears to disagree with frontmatter; frontmatter value was used`,
        file: inspection.relativePath,
      });
    }
  }

  return warnings;
}

function getWorkoutStepLines(inspection: VaultFileInspection): SectionLine[] {
  const workoutSteps = getLiveSectionLines(inspection.markdown, "Workout Steps");

  if (workoutSteps.length > 0) return workoutSteps;

  return getLiveSectionLines(inspection.markdown, "Steps");
}

function getNutritionTaskLines(inspection: VaultFileInspection): SectionLine[] {
  const tasks = getLiveSectionLines(inspection.markdown, "Tasks");

  if (tasks.length > 0) return tasks;

  return getLiveSectionLines(inspection.markdown, "Checklist");
}

function validationWarnings(inspection: VaultFileInspection): AdapterWarning[] {
  return inspection.findings
    .filter((finding) => finding.severity === "warning")
    .map((finding) => ({
      code: finding.code,
      message: finding.message,
      file: finding.file,
      line: finding.line,
      field: finding.field,
    }));
}

async function assertReadableDirectory(vaultPath: string) {
  let stats;

  try {
    stats = await stat(vaultPath);
  } catch {
    throw new VaultAdapterError(
      "VAULT_PATH_UNREADABLE",
      `Vault path does not exist or is not readable: ${vaultPath}`,
      { exitCode: 2 },
    );
  }

  if (!stats.isDirectory()) {
    throw new VaultAdapterError(
      "VAULT_PATH_NOT_DIRECTORY",
      `Vault path must be a directory: ${vaultPath}`,
      { exitCode: 2 },
    );
  }
}

function requireStringField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  if (!getStringFrontmatterValue(inspection.frontmatter, field)) {
    findings.push(createFieldFinding(inspection, field, {
      code: "MISSING_FIELD",
      message: `Missing required frontmatter field: ${field}`,
    }));
  }
}

function validateDateField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value || !datePattern.test(value)) {
    findings.push(createFieldFinding(inspection, field, {
      code: "INVALID_DATE",
      message: `${field} must use YYYY-MM-DD`,
    }));
  }
}

function validateTimestampField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
  field: string,
) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value || !timestampPattern.test(value) || Number.isNaN(Date.parse(value))) {
    findings.push(createFieldFinding(inspection, field, {
      code: "INVALID_TIMESTAMP",
      message: `${field} must be a valid ISO timestamp`,
    }));
  }
}

function validateStatusField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const value = getStringFrontmatterValue(inspection.frontmatter, "status");

  if (!value || !statusPattern.test(value)) {
    findings.push(createFieldFinding(inspection, "status", {
      code: "INVALID_FIELD",
      message: "status must be a non-empty kebab-case string",
    }));
  }
}

function validateManagedByField(
  inspection: VaultFileInspection,
  findings: ValidationFinding[],
) {
  const value = getStringFrontmatterValue(inspection.frontmatter, "managed_by");

  if (!value || !approvedManagedBy.has(value)) {
    findings.push(createFieldFinding(inspection, "managed_by", {
      code: "INVALID_MANAGED_BY",
      message: "managed_by must be an approved ownership value",
    }));
  }
}

function getRequiredString(inspection: VaultFileInspection, field: string) {
  const value = getStringFrontmatterValue(inspection.frontmatter, field);

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_FITNESS_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function getRequiredNumber(inspection: VaultFileInspection, field: string) {
  const value = getNumberFrontmatterValue(inspection.frontmatter, field);

  if (typeof value !== "number") {
    throw new VaultAdapterError(
      "MISSING_FITNESS_FIELD",
      `Missing required numeric frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function getRequiredRawValue(inspection: VaultFileInspection, field: string) {
  const value = inspection.rawFrontmatterValues[field];

  if (!value) {
    throw new VaultAdapterError(
      "MISSING_FITNESS_FIELD",
      `Missing required frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function getRequiredStringArray(inspection: VaultFileInspection, field: string) {
  const value = inspection.frontmatter[field];

  if (
    !Array.isArray(value) ||
    !value.every((item) => typeof item === "string")
  ) {
    throw new VaultAdapterError(
      "MISSING_FITNESS_FIELD",
      `Missing required string-array frontmatter field ${field} in ${inspection.relativePath}`,
    );
  }

  return value;
}

function createFieldFinding(
  inspection: VaultFileInspection,
  field: string,
  options: {
    code: ValidationCode;
    message: string;
  },
): ValidationFinding {
  return {
    severity: "error",
    code: options.code,
    message: options.message,
    file: inspection.relativePath,
    field,
  };
}

function calculateProgress(current: number, goal: number) {
  if (goal <= 0) return 0;

  return Math.min(100, Math.round((current / goal) * 100));
}

function formatMetricNumber(value: number) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

function extractNumbers(value: string) {
  return [...value.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map((match) =>
    Number(match[0].replace(/,/g, "")),
  );
}

function sortWarnings(warnings: AdapterWarning[]) {
  return [...warnings].sort(
    (a, b) =>
      (a.file ?? "").localeCompare(b.file ?? "") ||
      (a.line ?? 0) - (b.line ?? 0) ||
      a.code.localeCompare(b.code) ||
      a.message.localeCompare(b.message),
  );
}

function isPathInside(candidate: string, parent: string) {
  const relative = path.relative(parent, candidate);

  return Boolean(relative) && !relative.startsWith("..") && !path.isAbsolute(relative);
}

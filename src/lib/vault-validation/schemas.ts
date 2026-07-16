import { z } from "zod";

export interface ContentTypeSchema {
  type: string;
  requiredFields: string[];
  requiredHeadings?: RequiredHeading[];
  requiresCheckbox?: boolean;
  requiresTemplateFlag?: boolean;
  requiresTemplateFor?: boolean;
  requiredManagedBy?: "human" | "agent" | "shared" | "integration" | "derived";
  disallowProgress?: boolean;
}

export type RequiredHeading = string | string[];

export const commonFrontmatterFields = [
  "schema_version",
  "id",
  "type",
  "title",
  "status",
  "managed_by",
  "created_at",
  "updated_at",
] as const;

const baseSchema = {
  requiredFields: [...commonFrontmatterFields],
} satisfies Pick<ContentTypeSchema, "requiredFields">;

export const contentTypeRegistry = {
  "daily-snapshot": {
    type: "daily-snapshot",
    ...baseSchema,
    requiredHeadings: [
      "Chief of Staff Brief",
      "Focus",
      "Work Tasks",
      "Personal Tasks",
      "Schedule",
      "Attention",
      "Related",
    ],
  },
  "weekly-schedule": {
    type: "weekly-schedule",
    ...baseSchema,
    requiredHeadings: [
      "Weekly Schedule",
      "Weekly Focus",
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
      "Unscheduled Priorities",
      "Notes",
      "Related",
    ],
  },
  "work-profile": {
    type: "work-profile",
    ...baseSchema,
    requiredHeadings: [
      "Current Focus",
      "Next Milestone",
      "Active Priorities",
      "Risk",
      "Areas of Focus",
      ["Related Notes", "Related Meeting Notes", "Related Documents"],
    ],
  },
  "meeting-note": {
    type: "meeting-note",
    ...baseSchema,
    requiredHeadings: [
      "Summary",
      "Decisions",
      "Action Items",
      "Open Questions",
      "Related Files",
    ],
  },
  document: { type: "document", ...baseSchema },
  "workout-plan": {
    type: "workout-plan",
    ...baseSchema,
    requiredHeadings: ["Notes", "Modifications", "Completion Summary"],
    requiresCheckbox: true,
  },
  nutrition: {
    type: "nutrition",
    ...baseSchema,
    requiredHeadings: [["Tasks", "Checklist"], "Metrics"],
    requiresCheckbox: true,
  },
  "news-briefing": { type: "news-briefing", ...baseSchema },
  "market-snapshot": { type: "market-snapshot", ...baseSchema },
  "quarterly-goal": {
    type: "quarterly-goal",
    ...baseSchema,
    requiredHeadings: [
      "Description",
      "Why It Matters",
      "Current Status",
      "Next Milestone",
      "Related Projects",
      "Agent Suggestions",
    ],
    requiredManagedBy: "human",
  },
  "life-goal": {
    type: "life-goal",
    ...baseSchema,
    requiredHeadings: [
      "Vision",
      "Why It Matters",
      "What This Represents",
      "Related Goals",
    ],
    requiredManagedBy: "human",
    disallowProgress: true,
  },
  "dashboard-config": { type: "dashboard-config", ...baseSchema },
  template: {
    type: "template",
    ...baseSchema,
    requiresTemplateFlag: true,
    requiresTemplateFor: true,
  },
  agent_instructions: { type: "agent_instructions", ...baseSchema },
  agent_permissions: { type: "agent_permissions", ...baseSchema },
  agent_log: { type: "agent_log", ...baseSchema },
  data_contract: { type: "data_contract", ...baseSchema },
  schema_reference: { type: "schema_reference", ...baseSchema },
  inbox: { type: "inbox", ...baseSchema },
  quick_capture: { type: "quick_capture", ...baseSchema },
  "archive-index": { type: "archive-index", ...baseSchema },
  vault_home: { type: "vault_home", ...baseSchema },
  readme: { type: "readme", ...baseSchema },
} satisfies Record<string, ContentTypeSchema>;

export type KnownContentType = keyof typeof contentTypeRegistry;

export function getContentTypeSchema(type: string): ContentTypeSchema | undefined {
  return (contentTypeRegistry as Record<string, ContentTypeSchema>)[type];
}

export const validationSeveritySchema = z.enum(["error", "warning", "info"]);

export const validationFindingSchema = z.object({
  severity: validationSeveritySchema,
  code: z.string(),
  message: z.string(),
  file: z.string().optional(),
  line: z.number().int().positive().optional(),
  field: z.string().optional(),
});

export const vaultValidationSummarySchema = z.object({
  markdownFiles: z.number().int().nonnegative(),
  liveRecords: z.number().int().nonnegative(),
  templates: z.number().int().nonnegative(),
  errors: z.number().int().nonnegative(),
  warnings: z.number().int().nonnegative(),
});

export const vaultValidationResultSchema = z.object({
  valid: z.boolean(),
  strict: z.boolean(),
  vaultPath: z.string(),
  scannedAt: z.string(),
  summary: vaultValidationSummarySchema,
  typeCounts: z.record(z.string(), z.number().int().nonnegative()),
  findings: z.array(validationFindingSchema),
});

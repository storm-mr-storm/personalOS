export type ValidationSeverity = "error" | "warning" | "info";

export type ValidationCode =
  | "AGENT_LOG_APPEND_ONLY_MISSING"
  | "AMBIGUOUS_WIKI_LINK"
  | "BROKEN_WIKI_LINK"
  | "DAILY_SCHEDULE_EVENT_MISSING"
  | "DAILY_SCHEDULE_TIME_MISMATCH"
  | "DEMO_LABEL_MISSING"
  | "DUPLICATE_ID"
  | "DUPLICATE_BASENAME"
  | "DUPLICATE_EVENT_ID"
  | "EMPTY_SECTION"
  | "EVENT_END_BEFORE_START"
  | "EVENT_OUTSIDE_WEEK"
  | "FINANCE_PERSONAL_ACCOUNT_FIELD"
  | "GOAL_PERMISSION_MISSING"
  | "INVALID_ALL_DAY_VALUE"
  | "INVALID_CONTENT_TYPE"
  | "INVALID_DATE"
  | "INVALID_EVENT_CATEGORY"
  | "INVALID_EVENT_ID"
  | "INVALID_EVENT_SOURCE"
  | "INVALID_EVENT_STATUS"
  | "INVALID_EVENT_TIMESTAMP"
  | "INVALID_FIELD"
  | "INVALID_ID"
  | "INVALID_ISO_WEEK"
  | "INVALID_MANAGED_BY"
  | "INVALID_PROGRESS"
  | "INVALID_SCHEMA_VERSION"
  | "INVALID_TIMESTAMP"
  | "INVALID_WEEK_RANGE"
  | "INVALID_YAML"
  | "LIFE_GOAL_HAS_PROGRESS"
  | "MISSING_CHECKBOX"
  | "MISSING_EVENT_FIELD"
  | "MISSING_FIELD"
  | "MISSING_FRONTMATTER"
  | "MISSING_HEADING"
  | "PROHIBITED_CONTENT"
  | "PROTECTED_GOAL_OWNERSHIP"
  | "TEMPLATE_FLAG_MISSING";

export interface ValidationFinding {
  severity: ValidationSeverity;
  code: ValidationCode;
  message: string;
  file?: string;
  line?: number;
  field?: string;
}

export interface VaultValidationSummary {
  markdownFiles: number;
  liveRecords: number;
  templates: number;
  errors: number;
  warnings: number;
}

export type VaultTypeCounts = Record<string, number>;

export interface VaultValidationResult {
  valid: boolean;
  strict: boolean;
  vaultPath: string;
  scannedAt: string;
  summary: VaultValidationSummary;
  typeCounts: VaultTypeCounts;
  findings: ValidationFinding[];
}

export interface ValidateVaultOptions {
  vaultPath: string;
  strict?: boolean;
}

export interface VaultFileInspection {
  relativePath: string;
  id?: string;
  type: string;
  isTemplate: boolean;
  frontmatter: Record<string, unknown>;
  rawFrontmatterValues: Record<string, string>;
  markdown: string;
  weeklyEvents: WeeklyScheduleEvent[];
  dailyScheduleRows: DailyScheduleRow[];
  wikiLinks: WikiLinkReference[];
  findings: ValidationFinding[];
}

export interface WikiLinkReference {
  raw: string;
  target: string;
  fileTarget: string;
  alias?: string;
  heading?: string;
  line: number;
}

export interface WeeklyScheduleEvent {
  title: string;
  eventId?: string;
  start?: string;
  end?: string;
  category?: string;
  source?: string;
  status?: string;
  allDay?: string;
  location?: string;
  notes?: string;
  related?: string;
  file: string;
  line: number;
  fieldLines: Record<string, number>;
}

export interface DailyScheduleRow {
  title: string;
  timeLabel: string;
  normalizedTime: string;
  date: string;
  file: string;
  line: number;
}

export class VaultValidationConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VaultValidationConfigError";
  }
}

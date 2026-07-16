import matter from "gray-matter";

export type FrontmatterRecord = Record<string, unknown>;

export interface ParsedMarkdown {
  data: FrontmatterRecord;
  content: string;
  rawFrontmatter: string;
  fieldLines: Record<string, number>;
  rawValues: Record<string, string>;
}

export class MissingFrontmatterError extends Error {
  constructor() {
    super("Markdown file is missing YAML frontmatter");
    this.name = "MissingFrontmatterError";
  }
}

export class InvalidYamlFrontmatterError extends Error {
  line?: number;

  constructor(message: string, line?: number) {
    super(message);
    this.name = "InvalidYamlFrontmatterError";
    this.line = line;
  }
}

export function parseMarkdownFrontmatter(markdown: string): ParsedMarkdown {
  const rawFrontmatter = extractRawFrontmatter(markdown);
  const metadata = getFieldMetadata(rawFrontmatter);
  let parsed;

  try {
    parsed = matter(markdown);
  } catch (error) {
    throw new InvalidYamlFrontmatterError(
      error instanceof Error ? error.message : "Invalid YAML frontmatter",
      getYamlErrorLine(error),
    );
  }

  return {
    data: parsed.data as FrontmatterRecord,
    content: parsed.content,
    rawFrontmatter,
    fieldLines: metadata.fieldLines,
    rawValues: metadata.rawValues,
  };
}

export function getStringFrontmatterValue(
  data: FrontmatterRecord,
  field: string,
) {
  const value = data[field];

  return typeof value === "string" ? value : undefined;
}

export function getBooleanFrontmatterValue(
  data: FrontmatterRecord,
  field: string,
) {
  const value = data[field];

  return typeof value === "boolean" ? value : undefined;
}

export function getNumberFrontmatterValue(
  data: FrontmatterRecord,
  field: string,
) {
  const value = data[field];

  return typeof value === "number" ? value : undefined;
}

function extractRawFrontmatter(markdown: string) {
  const lines = markdown.split(/\r?\n/);

  if (lines[0]?.trim() !== "---") {
    throw new MissingFrontmatterError();
  }

  const closingIndex = lines.findIndex(
    (line, index) => index > 0 && line.trim() === "---",
  );

  if (closingIndex === -1) {
    throw new InvalidYamlFrontmatterError(
      "YAML frontmatter is missing a closing delimiter",
      1,
    );
  }

  return lines.slice(1, closingIndex).join("\n");
}

function getFieldMetadata(rawFrontmatter: string) {
  const fieldLines: Record<string, number> = {};
  const rawValues: Record<string, string> = {};
  const lines = rawFrontmatter.split(/\r?\n/);

  lines.forEach((line, index) => {
    const match = /^([A-Za-z0-9_-]+):(?:\s*(.*))?$/.exec(line);

    if (!match) return;

    const [, field, rawValue = ""] = match;

    fieldLines[field] = index + 2;
    rawValues[field] = stripYamlScalarQuotes(rawValue.trim());
  });

  return { fieldLines, rawValues };
}

function stripYamlScalarQuotes(value: string) {
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  return value;
}

function getYamlErrorLine(error: unknown) {
  const maybeMarkedError = error as { mark?: { line?: number } };
  const line = maybeMarkedError.mark?.line;

  return typeof line === "number" ? line + 2 : undefined;
}

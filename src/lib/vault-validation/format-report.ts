import type { VaultValidationResult } from "./types";

export interface FormatReportOptions {
  json?: boolean;
  strict?: boolean;
}

export function formatReport(
  result: VaultValidationResult,
  options: FormatReportOptions = {},
) {
  if (options.json) {
    return JSON.stringify(result, null, 2);
  }

  const lines = [
    "Obsidian Vault Validator",
    "",
    `Vault: ${result.vaultPath}`,
    `Mode: ${options.strict ? "strict" : "normal"}`,
    "",
    "Summary",
    `- Files scanned: ${result.summary.markdownFiles}`,
    `- Live records: ${result.summary.liveRecords}`,
    `- Templates: ${result.summary.templates}`,
    `- Errors: ${result.summary.errors}`,
    `- Warnings: ${result.summary.warnings}`,
    "",
    "Type counts",
    ...formatTypeCounts(result.typeCounts),
  ];

  if (result.findings.length > 0) {
    lines.push("", "Findings", ...formatGroupedFindings(result.findings));
  }

  lines.push("", getFinalMessage(result));

  return lines.join("\n");
}

function formatTypeCounts(typeCounts: VaultValidationResult["typeCounts"]) {
  const entries = Object.entries(typeCounts).sort(([a], [b]) =>
    a.localeCompare(b),
  );

  if (entries.length === 0) {
    return ["- None"];
  }

  return entries.map(([type, count]) => `- ${type}: ${count}`);
}

function formatFinding(finding: VaultValidationResult["findings"][number]) {
  const location = [finding.file, finding.line, finding.field]
    .filter(Boolean)
    .join(":");

  return `- [${finding.severity}] ${finding.code}: ${finding.message}${
    location ? ` (${location})` : ""
  }`;
}

function formatGroupedFindings(
  findings: VaultValidationResult["findings"],
) {
  const lines: string[] = [];
  const groups = [
    ["error", "Errors"],
    ["warning", "Warnings"],
    ["info", "Info"],
  ] as const;

  for (const [severity, label] of groups) {
    const severityFindings = findings.filter(
      (finding) => finding.severity === severity,
    );

    if (severityFindings.length === 0) continue;

    lines.push(`${label}:`);
    lines.push(...severityFindings.map(formatFinding));
  }

  return lines;
}

function getFinalMessage(result: VaultValidationResult) {
  if (result.valid) {
    return "Result: PASS";
  }

  if (result.summary.errors > 0) {
    return "Result: FAIL - validation errors found";
  }

  return "Result: FAIL - warnings are treated as failures in strict mode";
}

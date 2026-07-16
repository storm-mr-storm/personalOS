import {
  getLiveMarkdownLines,
  getSection,
  type MarkdownSection,
} from "@/lib/vault-validation/markdown";

export interface SectionLine {
  line: number;
  text: string;
}

export function getLiveSectionLines(
  markdown: string,
  heading: string,
): SectionLine[] {
  const section = getSection(markdown, heading);

  if (!section) return [];

  return filterLiveSectionLines(markdown, section);
}

export function getSectionText(markdown: string, heading: string) {
  const lines = trimBlankLines(getLiveSectionLines(markdown, heading));

  return lines.map(({ text }) => text).join("\n").trim();
}

export function parseBulletList(markdown: string, heading: string) {
  return getLiveSectionLines(markdown, heading)
    .map(({ text }) => /^\s*[-*]\s+(?!\[[ xX]\]\s+)(.+?)\s*$/.exec(text))
    .filter((match): match is RegExpExecArray => Boolean(match))
    .map((match) => match[1].trim());
}

function filterLiveSectionLines(markdown: string, section: MarkdownSection) {
  const liveLines = new Set(getLiveMarkdownLines(markdown).map(({ line }) => line));

  return section.bodyLines.filter(({ line }) => liveLines.has(line));
}

function trimBlankLines(lines: SectionLine[]) {
  let start = 0;
  let end = lines.length;

  while (start < end && lines[start].text.trim().length === 0) {
    start += 1;
  }

  while (end > start && lines[end - 1].text.trim().length === 0) {
    end -= 1;
  }

  return lines.slice(start, end);
}

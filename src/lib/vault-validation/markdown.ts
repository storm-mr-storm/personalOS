import { readdir } from "node:fs/promises";
import path from "node:path";

const ignoredDirectories = new Set([".git", ".obsidian", "node_modules"]);

function isHiddenFile(name: string) {
  return name.startsWith(".");
}

function isMarkdownFile(name: string) {
  return name.toLowerCase().endsWith(".md");
}

function toPosixPath(filePath: string) {
  return filePath.split(path.sep).join(path.posix.sep);
}

export function getRelativeVaultPath(vaultPath: string, filePath: string) {
  return toPosixPath(path.relative(vaultPath, filePath));
}

export async function findMarkdownFiles(vaultPath: string) {
  const files: string[] = [];

  async function walk(directory: string) {
    const entries = await readdir(directory, { withFileTypes: true });

    for (const entry of entries) {
      if (isHiddenFile(entry.name)) continue;

      const entryPath = path.join(directory, entry.name);

      if (entry.isDirectory()) {
        if (ignoredDirectories.has(entry.name)) continue;
        await walk(entryPath);
        continue;
      }

      if (entry.isFile() && isMarkdownFile(entry.name)) {
        files.push(entryPath);
      }
    }
  }

  await walk(vaultPath);

  return files.sort((a, b) =>
    getRelativeVaultPath(vaultPath, a).localeCompare(
      getRelativeVaultPath(vaultPath, b),
    ),
  );
}

export interface MarkdownHeading {
  depth: number;
  title: string;
  line: number;
}

export interface MarkdownSection {
  heading: MarkdownHeading;
  bodyLines: Array<{
    line: number;
    text: string;
  }>;
}

export interface FencedCodeBlock {
  language: string;
  startLine: number;
  endLine: number;
  content: string;
}

export function parseMarkdownHeadings(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const headings: MarkdownHeading[] = [];
  let inFrontmatter = lines[0]?.trim() === "---";
  let inFence = false;

  lines.forEach((line, index) => {
    const lineNumber = index + 1;

    if (inFrontmatter) {
      if (lineNumber > 1 && line.trim() === "---") {
        inFrontmatter = false;
      }
      return;
    }

    if (isFenceDelimiter(line)) {
      inFence = !inFence;
      return;
    }

    if (inFence) return;

    const match = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (!match) return;

    headings.push({
      depth: match[1].length,
      title: normalizeHeadingTitle(match[2]),
      line: lineNumber,
    });
  });

  return headings;
}

export function getSection(
  markdown: string,
  requiredHeading: string,
): MarkdownSection | undefined {
  const headings = parseMarkdownHeadings(markdown);
  const headingIndex = headings.findIndex((heading) =>
    headingMatches(heading.title, requiredHeading),
  );

  if (headingIndex === -1) return undefined;

  const heading = headings[headingIndex];
  const nextPeerIndex = headings.findIndex(
    (candidate, index) =>
      index > headingIndex && candidate.depth <= heading.depth,
  );
  const endLine =
    nextPeerIndex === -1
      ? markdown.split(/\r?\n/).length + 1
      : headings[nextPeerIndex].line;
  const lines = markdown.split(/\r?\n/);
  const bodyLines = lines
    .map((text, index) => ({ line: index + 1, text }))
    .filter(({ line }) => line > heading.line && line < endLine);

  return { heading, bodyLines };
}

export function sectionHasContent(section: MarkdownSection) {
  return section.bodyLines.some(({ text }) => text.trim().length > 0);
}

export function hasMarkdownCheckbox(markdown: string) {
  return getLiveMarkdownLines(markdown).some(({ text }) =>
    /^\s*[-*]\s+\[[ xX]\]\s+/.test(text),
  );
}

export function getFencedCodeBlocks(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const blocks: FencedCodeBlock[] = [];
  let current:
    | {
        language: string;
        startLine: number;
        contentLines: string[];
      }
    | undefined;

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const fence = getFenceDelimiter(line);

    if (!fence) {
      current?.contentLines.push(line);
      return;
    }

    if (!current) {
      current = {
        language: fence.language.toLowerCase(),
        startLine: lineNumber,
        contentLines: [],
      };
      return;
    }

    blocks.push({
      language: current.language,
      startLine: current.startLine,
      endLine: lineNumber,
      content: current.contentLines.join("\n"),
    });
    current = undefined;
  });

  return blocks;
}

export function getLiveMarkdownLines(markdown: string) {
  const lines = markdown.split(/\r?\n/);
  const liveLines: Array<{ line: number; text: string }> = [];
  let inFrontmatter = lines[0]?.trim() === "---";
  let inFence = false;

  lines.forEach((text, index) => {
    const line = index + 1;

    if (inFrontmatter) {
      if (line > 1 && text.trim() === "---") {
        inFrontmatter = false;
      }
      return;
    }

    if (isFenceDelimiter(text)) {
      inFence = !inFence;
      return;
    }

    if (!inFence) {
      liveLines.push({ line, text });
    }
  });

  return liveLines;
}

function headingMatches(actual: string, required: string) {
  return (
    actual === required ||
    actual.startsWith(`${required},`) ||
    actual.startsWith(`${required} `)
  );
}

function normalizeHeadingTitle(title: string) {
  return title.replace(/\s+#+\s*$/, "").trim();
}

function isFenceDelimiter(line: string) {
  return getFenceDelimiter(line) !== undefined;
}

function getFenceDelimiter(line: string) {
  const match = /^\s*(```|~~~)\s*([A-Za-z0-9_-]+)?/.exec(line);

  if (!match) return undefined;

  return {
    marker: match[1],
    language: match[2] ?? "",
  };
}

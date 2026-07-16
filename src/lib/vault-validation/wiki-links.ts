import { getLiveMarkdownLines } from "./markdown";
import type { WikiLinkReference } from "./types";

export function extractWikiLinks(markdown: string): WikiLinkReference[] {
  const links: WikiLinkReference[] = [];
  const wikiLinkPattern = /\[\[([^\]]+)\]\]/g;

  for (const { line, text } of getLiveMarkdownLines(markdown)) {
    for (const match of text.matchAll(wikiLinkPattern)) {
      const rawTarget = match[1].trim();
      const [targetWithHeading, alias] = splitOnce(rawTarget, "|");
      const [fileTarget, heading] = splitOnce(targetWithHeading.trim(), "#");
      const normalizedFileTarget = fileTarget.trim();

      if (isExternalUrl(normalizedFileTarget)) continue;

      links.push({
        raw: match[0],
        target: rawTarget,
        fileTarget: stripMarkdownExtension(normalizedFileTarget),
        alias: alias?.trim(),
        heading: heading?.trim(),
        line,
      });
    }
  }

  return links;
}

function splitOnce(value: string, separator: string) {
  const index = value.indexOf(separator);

  if (index === -1) return [value, undefined] as const;

  return [value.slice(0, index), value.slice(index + 1)] as const;
}

function stripMarkdownExtension(value: string) {
  return value.replace(/\.md$/i, "");
}

function isExternalUrl(value: string) {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
}

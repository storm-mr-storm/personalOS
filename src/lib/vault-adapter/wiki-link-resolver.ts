import path from "node:path";

import {
  findMarkdownFiles,
  getRelativeVaultPath,
} from "@/lib/vault-validation/markdown";

import type { AdapterWarning, ResolvedVaultLink } from "./types";

export async function createVaultWikiLinkResolver(vaultPath: string) {
  const files = await findMarkdownFiles(vaultPath);
  const paths = new Map<string, string>();
  const filesByBasename = new Map<string, string[]>();

  for (const filePath of files) {
    const relativePath = getRelativeVaultPath(vaultPath, filePath);
    const extensionless = stripMarkdownExtension(relativePath);
    paths.set(extensionless, relativePath);

    const basename = path.posix.basename(extensionless);
    const matches = filesByBasename.get(basename) ?? [];
    matches.push(relativePath);
    filesByBasename.set(basename, matches);
  }

  return (target: string) => {
    const normalizedTarget = stripMarkdownExtension(target.trim());

    if (normalizedTarget.includes("/")) {
      const resolvedPath = paths.get(normalizedTarget);

      return {
        resolved: Boolean(resolvedPath),
        resolvedPath,
        ambiguous: false,
      };
    }

    const matches = filesByBasename.get(normalizedTarget) ?? [];

    return {
      resolved: matches.length === 1,
      resolvedPath: matches.length === 1 ? matches[0] : undefined,
      ambiguous: matches.length > 1,
    };
  };
}

export function parseWikiLinksFromText(options: {
  text: string;
  resolve: Awaited<ReturnType<typeof createVaultWikiLinkResolver>>;
  sourceFile: string;
  line?: number;
  warningPrefix?: string;
}) {
  const links: ResolvedVaultLink[] = [];
  const warnings: AdapterWarning[] = [];
  const wikiLinkPattern = /\[\[([^\]]+)\]\]/g;

  for (const match of options.text.matchAll(wikiLinkPattern)) {
    const parsed = parseWikiLinkTarget(match[1]);
    const resolution = options.resolve(parsed.fileTarget);
    const link: ResolvedVaultLink = {
      target: parsed.target,
      resolved: resolution.resolved,
    };

    if (parsed.alias) link.alias = parsed.alias;
    if (resolution.resolvedPath) link.resolvedPath = resolution.resolvedPath;

    links.push(link);

    if (!resolution.resolved) {
      const prefix = options.warningPrefix ?? "RELATED";
      warnings.push({
        code: resolution.ambiguous
          ? `AMBIGUOUS_${prefix}_WIKI_LINK`
          : `BROKEN_${prefix}_WIKI_LINK`,
        message: `${resolution.ambiguous ? "Ambiguous" : "Broken"} wiki-link target: ${parsed.fileTarget}`,
        file: options.sourceFile,
        line: options.line,
      });
    }
  }

  return { links, warnings };
}

function parseWikiLinkTarget(rawTarget: string) {
  const [targetWithHeading, alias] = splitOnce(rawTarget.trim(), "|");
  const [fileTarget] = splitOnce(targetWithHeading.trim(), "#");

  return {
    target: targetWithHeading.trim(),
    fileTarget: stripMarkdownExtension(fileTarget.trim()),
    alias: alias?.trim(),
  };
}

function splitOnce(value: string, separator: string) {
  const index = value.indexOf(separator);

  if (index === -1) return [value, undefined] as const;

  return [value.slice(0, index), value.slice(index + 1)] as const;
}

function stripMarkdownExtension(value: string) {
  return value.replace(/\.md$/i, "");
}

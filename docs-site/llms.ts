/**
 * llms.txt is the language-model index of the published documentation.
 * It is rendered from the catalog at site-build time, so the index cannot
 * name a page the site does not publish. Each catalog group becomes one
 * H2 link list, the shape the llms.txt convention expects.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import {
  DOCS,
  LLMS_FULL_PATH,
  PUBLISHED_SITE_ORIGIN,
  SITE_DEFINITION,
  SITE_TAGLINE,
  publishedPageHref,
} from "./catalog.js";
import { isAuthoredPage, pageMeta } from "./page-meta.js";

export function renderLlmsTxt(repoRoot: string): string {
  const lines = [
    "# Kibi",
    "",
    `> ${SITE_TAGLINE}`,
    "",
    SITE_DEFINITION,
    "",
    "Kibi keeps product intent, requirements, and their proof in the repository beside the code, so coding agents carry them across sessions and branches. Agents reach it through the kibi-mcp Model Context Protocol server or the kibi CLI. Start with the guide; the reference is the exact CLI, MCP, and schema contract.",
    "",
    `The full text of every page below is in ${PUBLISHED_SITE_ORIGIN}/${LLMS_FULL_PATH}.`,
  ];
  let heading = "";
  for (const page of DOCS) {
    const section = page.section === "guide" ? "Guide" : "Reference";
    const next = `## ${section}: ${page.group}`;
    if (next !== heading) {
      heading = next;
      lines.push("", heading, "");
    }
    const raw = readFileSync(path.join(repoRoot, page.source), "utf8");
    const meta = pageMeta(page, raw);
    lines.push(
      `- [${meta.title}](${publishedPageHref(page)}): ${oneLine(meta.description)}`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

function oneLine(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * llms-full.txt carries the complete Markdown of every catalog page, in
 * catalog order, so a language model can read the whole documentation in one
 * request. Each page opens with its title, published URL and description.
 */
export function renderLlmsFullTxt(repoRoot: string): string {
  const parts = [
    "# Kibi documentation",
    "",
    `> ${SITE_DEFINITION}`,
    "",
    `This file holds the full text of the Kibi documentation published at ${PUBLISHED_SITE_ORIGIN}/. Each page starts with its title, URL and summary.`,
  ];
  for (const page of DOCS) {
    const raw = readFileSync(path.join(repoRoot, page.source), "utf8");
    const meta = pageMeta(page, raw);
    // A mirrored document's own h1 repeats the title written above it.
    const body = isAuthoredPage(page)
      ? meta.body
      : meta.body.replace(/^#\s+[^\n]*\n+/, "");
    parts.push(
      "",
      "---",
      "",
      `# ${meta.title}`,
      "",
      `URL: ${publishedPageHref(page)}`,
      ...(meta.description ? ["", `> ${oneLine(meta.description)}`] : []),
      "",
      body.trim(),
    );
  }
  parts.push("");
  return parts.join("\n");
}

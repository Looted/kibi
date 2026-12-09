/**
 * Page title and description, resolved once for every consumer. Pages authored
 * in docs-site/content/ carry front matter; mirrored docs/*.md sources take
 * their title and description from the catalog entry.
 */

import type { DocPage } from "./catalog.js";

export type FrontMatter = {
  title?: string;
  description?: string;
  body: string;
};

export function parseFrontMatter(raw: string): FrontMatter {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!match?.[1]) return { body: raw };
  const fields: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const at = line.indexOf(":");
    if (at <= 0) continue;
    fields[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return {
    title: fields.title,
    description: fields.description,
    body: raw.slice(match[0].length),
  };
}

export function isAuthoredPage(page: DocPage): boolean {
  return page.source.startsWith("docs-site/content/");
}

export function pageMeta(
  page: DocPage,
  raw: string,
): { title: string; description: string; body: string } {
  const front = isAuthoredPage(page) ? parseFrontMatter(raw) : { body: raw };
  return {
    title: front.title ?? page.title ?? page.slug,
    description: front.description ?? page.description ?? "",
    body: front.body,
  };
}

export const META_DESCRIPTION_MIN = 25;
export const META_DESCRIPTION_MAX = 160;

/**
 * Throws when a page's meta description is outside the length search results
 * and link previews accept. The length is counted after HTML-unescaping, as a
 * crawler reads it.
 */
export function assertMetaDescription(page: string, description: string): void {
  const text = description
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, "\u2019")
    .replace(/&amp;/g, "&");
  if (
    text.length < META_DESCRIPTION_MIN ||
    text.length > META_DESCRIPTION_MAX
  ) {
    throw new Error(
      `Meta description of ${page} is ${text.length} characters; it must be ${META_DESCRIPTION_MIN} to ${META_DESCRIPTION_MAX}.`,
    );
  }
}

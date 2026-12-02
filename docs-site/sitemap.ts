/**
 * sitemap.xml and robots.txt for the published documentation site. Both are
 * rendered from the catalog at site-build time, so search engines are only
 * pointed at pages the site publishes, under the published origin.
 */

import {
  DOCS,
  PUBLISHED_SITE_ORIGIN,
  publishedLandingHref,
  publishedLlmsIndexHref,
  publishedPageHref,
} from "./catalog.js";

export const SITEMAP_PATH = "sitemap.xml";
export const ROBOTS_PATH = "robots.txt";

/** Every published URL the sitemap lists: the landing page, each page, llms.txt. */
export function sitemapUrls(): string[] {
  return [
    publishedLandingHref(),
    ...DOCS.map((page) => publishedPageHref(page)),
    publishedLlmsIndexHref(),
  ];
}

export function renderSitemapXml(): string {
  const entries = sitemapUrls().map(
    (url) => `  <url><loc>${escapeXml(url)}</loc></url>`,
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    "</urlset>",
    "",
  ].join("\n");
}

export function renderRobotsTxt(): string {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${PUBLISHED_SITE_ORIGIN}/${SITEMAP_PATH}`,
    "",
  ].join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

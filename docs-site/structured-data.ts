/**
 * JSON-LD structured data for the published documentation site. Search
 * engines and answer engines read it to learn what Kibi is (a
 * SoftwareApplication), which questions the landing page answers (an
 * FAQPage), and that each documentation page is a technical article about
 * Kibi. Every node is derived from the catalog, the rendered pages and the
 * release manifest, so the structured data cannot describe a page, answer or
 * version the site does not publish.
 */

import {
  type DocPage,
  PUBLISHED_SITE_ORIGIN,
  publishedLandingHref,
  publishedOgImageHref,
  publishedPageHref,
} from "./catalog.js";

type JsonLdNode = Record<string, unknown>;

export const WEBSITE_ID = `${PUBLISHED_SITE_ORIGIN}/#website`;
export const SOFTWARE_ID = `${PUBLISHED_SITE_ORIGIN}/#software`;

/** Public profiles of the project that identify the same software. */
export const SOFTWARE_SAME_AS = [
  "https://github.com/Looted/kibi",
  "https://www.npmjs.com/package/@getkibi/cli",
  "https://www.npmjs.com/package/@getkibi/mcp",
  "https://glama.ai/mcp/servers/Looted/kibi",
  "https://x.com/kibi_dev",
] as const;

export type FaqEntry = { question: string; answer: string };

function websiteNode(description: string): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    url: publishedLandingHref(),
    name: "Kibi",
    description,
    inLanguage: "en",
    about: { "@id": SOFTWARE_ID },
  };
}

function softwareNode(description: string, version: string | null): JsonLdNode {
  return {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Kibi",
    description,
    url: publishedLandingHref(),
    image: publishedOgImageHref(),
    applicationCategory: "DeveloperApplication",
    applicationSubCategory: "Requirements framework for AI coding agents",
    operatingSystem: "Linux, macOS, Windows",
    softwareRequirements: "Node.js 22 or newer",
    ...(version ? { softwareVersion: version } : {}),
    license: "https://www.gnu.org/licenses/agpl-3.0.html",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    downloadUrl: "https://www.npmjs.com/package/@getkibi/cli",
    sameAs: [...SOFTWARE_SAME_AS],
  };
}

/** Structured data for the landing page: the site, the software, its FAQ. */
export function landingStructuredData(args: {
  description: string;
  version: string | null;
  faq: FaqEntry[];
}): JsonLdNode {
  const graph: JsonLdNode[] = [
    websiteNode(args.description),
    softwareNode(args.description, args.version),
  ];
  if (args.faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${publishedLandingHref()}#faq`,
      url: publishedLandingHref(),
      isPartOf: { "@id": WEBSITE_ID },
      mainEntity: args.faq.map((entry) => ({
        "@type": "Question",
        name: entry.question,
        acceptedAnswer: { "@type": "Answer", text: entry.answer },
      })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** Structured data for one documentation page: the article and its breadcrumb. */
export function pageStructuredData(args: {
  page: DocPage;
  title: string;
  description: string;
  sectionLanding: DocPage;
}): JsonLdNode {
  const { page, title, description, sectionLanding } = args;
  const url = publishedPageHref(page);
  const sectionName = page.section === "guide" ? "Guide" : "Reference";
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        "@id": `${url}#article`,
        headline: title,
        ...(description ? { description } : {}),
        url,
        mainEntityOfPage: url,
        image: publishedOgImageHref(),
        inLanguage: "en",
        articleSection: `${sectionName}: ${page.group}`,
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": SOFTWARE_ID },
        publisher: { "@id": SOFTWARE_ID },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Kibi",
            item: publishedLandingHref(),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: sectionName,
            item: publishedPageHref(sectionLanding),
          },
          { "@type": "ListItem", position: 3, name: title, item: url },
        ],
      },
    ],
  };
}

/**
 * The landing FAQ as question and answer text, read from its rendered
 * `<details>` items so the structured data repeats exactly what the page
 * shows.
 */
export function extractFaq(html: string): FaqEntry[] {
  const faq = /<div class="faq">([\s\S]*?)\n {4}<\/div>/.exec(html)?.[1] ?? "";
  const entries: FaqEntry[] = [];
  for (const match of faq.matchAll(
    /<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g,
  )) {
    const question = plainText(match[1] ?? "");
    const answer = [...(match[2] ?? "").matchAll(/<p>([\s\S]*?)<\/p>/g)]
      .map((paragraph) => plainText(paragraph[1] ?? ""))
      .filter(Boolean)
      .join("\n\n");
    if (question && answer) entries.push({ question, answer });
  }
  return entries;
}

function plainText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&rsquo;/g, "’")
    .replace(/&lsquo;/g, "‘")
    .replace(/&ldquo;/g, "“")
    .replace(/&rdquo;/g, "”")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&rarr;/g, "→")
    .replace(/&middot;/g, "·")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The `<script type="application/ld+json">` element for a node. `<` is
 * escaped so no string in the data can close the script element.
 */
export function jsonLdScript(node: JsonLdNode): string {
  const json = JSON.stringify(node).replace(/</g, "\\u003c");
  return `<script type="application/ld+json">${json}</script>`;
}

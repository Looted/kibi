import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// executable_for TEST-docs-site-pages
// Search and answer engines learn what Kibi is from the published site: JSON-LD
// on every page, the full documentation text for language models, and a 404
// page that keeps unknown addresses out of the index.

const repoRoot = path.resolve(import.meta.dir, "../../..");

type Catalog = {
  DOCS: ReadonlyArray<{
    section: string;
    slug: string;
    source: string;
    group: string;
  }>;
  PUBLISHED_SITE_ORIGIN: string;
  SITE_DEFINITION: string;
  SITE_LANDING_DESCRIPTION: string;
  SITE_TAGLINE: string;
  sitePagePath: (page: { section: string; slug: string }) => string;
};

type Node = Record<string, unknown> & { "@type": string };

let out = "";
let catalog: Catalog;

function read(rel: string): string {
  return readFileSync(path.join(out, rel), "utf8");
}

function jsonLd(html: string): Node[] {
  const scripts = [
    ...html.matchAll(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
    ),
  ];
  return scripts.flatMap(
    (match) => (JSON.parse(match[1] ?? "{}") as { "@graph": Node[] })["@graph"],
  );
}

beforeAll(async () => {
  // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
  catalog = (await import(
    path.join(repoRoot, "docs-site/catalog.ts")
  )) as Catalog;
  out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-discovery-"));
  // Builds under test never inherit the Pages website ID.
  const { KIBI_UMAMI_WEBSITE_ID: _ignored, ...env } = process.env;
  const built = spawnSync("bun", ["docs-site/build.ts", "--out", out], {
    cwd: repoRoot,
    encoding: "utf8",
    env,
  });
  expect(built.status).toBe(0);
});

afterAll(() => {
  if (out) rmSync(out, { recursive: true, force: true });
});

describe("documentation site discovery", () => {
  test("the landing page describes Kibi as software, with its MCP server and its FAQ as structured data", () => {
    const { PUBLISHED_SITE_ORIGIN, SITE_LANDING_DESCRIPTION } = catalog;
    const index = read("index.html");
    const description = /<meta name="description" content="([^"]*)">/.exec(
      index,
    )?.[1];
    expect(description).toBe(SITE_LANDING_DESCRIPTION);
    expect(description).toContain(
      "requirements framework for AI coding agents",
    );

    const graph = jsonLd(index);
    const software = graph.find(
      (node) => node["@type"] === "SoftwareApplication",
    );
    expect(software).toMatchObject({
      "@id": `${PUBLISHED_SITE_ORIGIN}/#software`,
      name: "Kibi",
      description,
      url: `${PUBLISHED_SITE_ORIGIN}/`,
      applicationCategory: "DeveloperApplication",
      isAccessibleForFree: true,
    });
    const release = JSON.parse(
      readFileSync(path.join(repoRoot, "packages/core/release.json"), "utf8"),
    ) as { release: string };
    expect(software?.softwareVersion).toBe(release.release);
    expect(graph.some((node) => node["@type"] === "WebSite")).toBe(true);

    // The FAQ structured data repeats every question the page shows.
    const faq = graph.find((node) => node["@type"] === "FAQPage") as
      | {
          mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
        }
      | undefined;
    const shown = [...index.matchAll(/<summary>([\s\S]*?)<\/summary>/g)].map(
      (match) => (match[1] ?? "").replace(/<[^>]*>/g, ""),
    );
    expect(shown.length).toBeGreaterThan(0);
    expect(faq?.mainEntity.map((entry) => entry.name)).toEqual(shown);
    for (const entry of faq?.mainEntity ?? []) {
      expect(entry.acceptedAnswer.text.length, entry.name).toBeGreaterThan(0);
      expect(entry.acceptedAnswer.text, entry.name).not.toMatch(/<[a-z]/);
    }
  });

  test("every catalog page is a technical article about Kibi with a breadcrumb", () => {
    const { DOCS, PUBLISHED_SITE_ORIGIN, sitePagePath } = catalog;
    for (const page of DOCS) {
      const rel = sitePagePath(page);
      const url = `${PUBLISHED_SITE_ORIGIN}/${rel}`;
      const html = read(rel);
      const title = /<h1>([^<]*)<\/h1>/.exec(html)?.[1];
      const graph = jsonLd(html);
      const article = graph.find((node) => node["@type"] === "TechArticle");
      expect(article, rel).toMatchObject({
        url,
        about: { "@id": `${PUBLISHED_SITE_ORIGIN}/#software` },
        isPartOf: { "@id": `${PUBLISHED_SITE_ORIGIN}/#website` },
      });
      expect(article?.headline, rel).toBe(
        (title as string)
          .replace(/&#39;/g, "'")
          .replace(/&quot;/g, '"')
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&amp;/g, "&"),
      );
      const crumbs = graph.find((node) => node["@type"] === "BreadcrumbList") as
        | { itemListElement: Array<{ item: string }> }
        | undefined;
      expect(
        crumbs?.itemListElement.map((item) => item.item),
        rel,
      ).toEqual([
        `${PUBLISHED_SITE_ORIGIN}/`,
        `${PUBLISHED_SITE_ORIGIN}/${page.section === "guide" ? "guide/welcome.html" : "reference/cli.html"}`,
        url,
      ]);
    }
  });

  test("llms.txt points at llms-full.txt (guide pages) and llms-reference.txt (reference pages)", () => {
    const { DOCS, PUBLISHED_SITE_ORIGIN, SITE_DEFINITION, sitePagePath } =
      catalog;
    const index = read("llms.txt");
    expect(index).toContain(`${PUBLISHED_SITE_ORIGIN}/llms-full.txt`);
    expect(index).toContain(`${PUBLISHED_SITE_ORIGIN}/llms-reference.txt`);
    expect(index).toContain(SITE_DEFINITION);
    const files: Record<string, string> = {
      guide: read("llms-full.txt"),
      reference: read("llms-reference.txt"),
    };
    for (const text of Object.values(files)) {
      expect(text.startsWith("# Kibi documentation\n")).toBe(true);
    }
    expect(files.guide).toContain("guide pages");
    expect(files.reference).toContain("reference pages");
    const previous: Record<string, number> = { guide: -1, reference: -1 };
    for (const page of DOCS) {
      const own = files[page.section];
      const other = files[page.section === "guide" ? "reference" : "guide"];
      const marker = `URL: ${PUBLISHED_SITE_ORIGIN}/${sitePagePath(page)}\n`;
      const at = own.indexOf(marker);
      // Each section's pages are in its own file, in catalog order.
      expect(at, page.slug).toBeGreaterThan(previous[page.section] ?? -1);
      previous[page.section] = at;
      expect(other.includes(marker), `${page.slug} in the other file`).toBe(
        false,
      );
      // The page's own text is in the file, without its front matter.
      const source = readFileSync(path.join(repoRoot, page.source), "utf8")
        .replace(/^---\n[\s\S]*?\n---\n/, "")
        .trim();
      const lastLine = source.split("\n").at(-1) ?? "";
      expect(own, page.slug).toContain(lastLine);
    }
    expect(DOCS.some((page) => page.section === "reference")).toBe(true);
    // Authored pages lose their front matter; the title heads the page instead.
    expect(files.guide).not.toContain("title: What is Kibi?");
    expect(files.guide).toContain("\n# What is Kibi?\n");
    // Small enough for fetchers that cut a large response off.
    expect(Buffer.byteLength(files.guide)).toBeLessThan(400 * 1024);
  });

  test("one opening line: the hero heading, llms.txt, README, AGENTS.md and the brand guide all say SITE_TAGLINE", () => {
    const { SITE_TAGLINE } = catalog;
    expect(SITE_TAGLINE).toBe(
      "Requirements your agent maintains, backed by fresh tests. Break one, and the commit fails.",
    );
    // The hero heading is the tagline's two sentences; it is the h1 text.
    const heading = /<h1 class="hero-title">([\s\S]*?)<\/h1>/.exec(
      read("index.html"),
    )?.[1];
    const text = (heading ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/&rsquo;/g, "'");
    expect(text).toBe(SITE_TAGLINE);
    expect(read("llms.txt")).toContain(`> ${SITE_TAGLINE}\n`);
    for (const file of ["README.md", "AGENTS.md", "docs/brand-guide.md"]) {
      const body = readFileSync(path.join(repoRoot, file), "utf8");
      expect(body, file).toContain(`**${SITE_TAGLINE}**`);
      expect(body, file).not.toContain("Prompt the intent");
    }
  });

  test("no built page links to index.html: the home link is the site root", () => {
    const pages = (readdirSync(out, { recursive: true }) as string[]).filter(
      (file) => file.endsWith(".html"),
    );
    expect(pages).toContain("index.html");
    const homeLinks = new Map<string, string>();
    for (const file of pages) {
      const html = read(file);
      const hrefs = [...html.matchAll(/\bhref="([^"]*)"/g)].map((m) => m[1]);
      for (const href of hrefs) {
        expect(href, `${file} links index.html`).not.toMatch(
          /(^|\/)index\.html([?#]|$)/,
        );
        expect(href, `${file} has an empty href`).not.toBe("");
      }
      const brand = /<a class="brand" href="([^"]*)"/.exec(html)?.[1];
      expect(brand, `${file} brand link`).toBeDefined();
      homeLinks.set(file, brand ?? "");
    }
    // Relative pages climb to the root directory; the landing page uses "./".
    expect(homeLinks.get("index.html")).toBe("./");
    expect(homeLinks.get("guide/welcome.html")).toBe("../");
    expect(homeLinks.get("404.html")).toBe("/");
  });

  test("every built page's meta, Open Graph and Twitter descriptions are 25 to 160 characters", () => {
    const unescaped = (value: string) =>
      value
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&rsquo;/g, "\u2019")
        .replace(/&amp;/g, "&");
    const pages = (readdirSync(out, { recursive: true }) as string[]).filter(
      (file) => file.endsWith(".html"),
    );
    expect(pages.length).toBeGreaterThan(20);
    for (const file of pages) {
      const html = read(file);
      const found = [
        /<meta name="description" content="([^"]*)"/,
        /<meta property="og:description" content="([^"]*)"/,
        /<meta name="twitter:description" content="([^"]*)"/,
      ].map((pattern) => pattern.exec(html)?.[1]);
      const [meta, og, twitter] = found;
      expect(meta, `${file} meta description`).toBeDefined();
      for (const value of found) {
        if (value === undefined) continue;
        const length = unescaped(value).length;
        expect(length, `${file}: ${value}`).toBeGreaterThanOrEqual(25);
        expect(length, `${file}: ${value}`).toBeLessThanOrEqual(160);
      }
      // The previews repeat the meta description (the 404 page has none).
      if (og !== undefined) expect(og, file).toBe(meta ?? "");
      if (twitter !== undefined) expect(twitter, file).toBe(meta ?? "");
    }
    expect(read("index.html")).toContain(
      "Kibi is a requirements framework for AI coding agents.",
    );
  });

  test("unknown addresses get a 404 page that search engines do not index", () => {
    const page = read("404.html");
    expect(page).toContain("<h1>Page not found</h1>");
    expect(page).toContain('<meta name="robots" content="noindex">');
    expect(page).not.toContain('rel="canonical"');
    expect(page).not.toContain("application/ld+json");
    // Served at any depth, so its links start at the site root.
    expect(page).toContain('<a href="/guide/quick-start.html">');
    expect(page).toContain('<script src="/search-index.js">');
  });

  test("the site root serves favicon.ico and an Apple touch icon, and every page links them", () => {
    const ico = readFileSync(path.join(out, "favicon.ico"));
    // ICONDIR: reserved 0, type 1 (icon), then the image count.
    expect(ico.readUInt16LE(0)).toBe(0);
    expect(ico.readUInt16LE(2)).toBe(1);
    const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) =>
      ico.readUInt8(6 + i * 16),
    ).sort((a, b) => a - b);
    expect(sizes).toEqual([16, 32, 48]);
    const touch = readFileSync(path.join(out, "apple-touch-icon.png"));
    expect(touch.subarray(1, 4).toString("latin1")).toBe("PNG");
    expect([touch.readUInt32BE(16), touch.readUInt32BE(20)]).toEqual([
      180, 180,
    ]);
    for (const [page, root] of [
      ["index.html", ""],
      ["guide/quick-start.html", "../"],
      ["404.html", "/"],
    ] as const) {
      const html = read(page);
      expect(html).toContain(
        `<link rel="icon" href="${root}favicon.ico" sizes="48x48">`,
      );
      expect(html).toContain(
        `<link rel="apple-touch-icon" href="${root}apple-touch-icon.png">`,
      );
      expect(html).toContain('type="image/svg+xml">');
    }
  });

  test("the guide publishes the use cases and the comparison, linked from the landing page and the README", () => {
    const { DOCS } = catalog;
    const useCases = DOCS.filter((page) => page.group === "Use cases").map(
      (page) => page.slug,
    );
    expect(useCases).toEqual([
      "consistent-agents",
      "enforce-agents-md",
      "prove-agent-changes",
      "compare",
      "benchmarks",
    ]);
    const index = read("index.html");
    const readme = readFileSync(path.join(repoRoot, "README.md"), "utf8");
    for (const slug of useCases) {
      expect(index, slug).toContain(`href="guide/${slug}.html"`);
      expect(readme, slug).toContain(`https://getkibi.dev/guide/${slug}.html`);
    }
  });
});

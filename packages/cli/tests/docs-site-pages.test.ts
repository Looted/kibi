import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// executable_for TEST-docs-site-pages
// The published site is rendered from this repository's docs and fails closed
// on a broken internal link. Project Pages publishes it beside the health report.

const repoRoot = path.resolve(import.meta.dir, "../../..");

function runDocsSite(out: string, extra: string[] = []) {
  // Builds under test never inherit the Pages website ID.
  const { KIBI_UMAMI_WEBSITE_ID: _ignored, ...env } = process.env;
  return spawnSync("bun", ["docs-site/build.ts", "--out", out, ...extra], {
    cwd: repoRoot,
    encoding: "utf8",
    env,
  });
}

/**
 * Mirrors the repository into `dst` with `overrides` (repo-relative path ->
 * content) replaced. Every other entry is a symlink, so a build pointed at the
 * mirror with `--source-root` reads the real tree and the test never writes a
 * file in the repository.
 */
function mirrorRepoWith(
  dst: string,
  overrides: Record<string, string | Buffer>,
  dir = "",
): void {
  mkdirSync(path.join(dst, dir), { recursive: true });
  for (const name of readdirSync(path.join(repoRoot, dir))) {
    if (!dir && (name === ".git" || name === "node_modules")) continue;
    const rel = dir ? `${dir}/${name}` : name;
    const target = path.join(dst, rel);
    if (rel in overrides) {
      writeFileSync(target, overrides[rel] as string | Buffer);
    } else if (
      Object.keys(overrides).some((key) => key.startsWith(`${rel}/`))
    ) {
      mirrorRepoWith(dst, overrides, rel);
    } else {
      symlinkSync(path.join(repoRoot, rel), target);
    }
  }
}

describe("documentation site pages", () => {
  test("every install entry point quotes the same agent setup prompt", async () => {
    // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
    const { AGENT_SETUP_PROMPT } = (await import(
      path.join(repoRoot, "docs-site/catalog.ts")
    )) as { AGENT_SETUP_PROMPT: string };
    for (const file of [
      "README.md",
      "docs/install.md",
      "docs-site/content/quick-start.md",
    ]) {
      const text = readFileSync(path.join(repoRoot, file), "utf8");
      expect(text, file).toContain(
        `\`\`\`prompt\n${AGENT_SETUP_PROMPT}\n\`\`\``,
      );
      // Manual installation stays available, but behind a toggle.
      expect(text, file).toContain("<summary>Manual installation</summary>");
    }
  });

  test("the landing page and README play the same terminal scenes", async () => {
    // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
    const { TERMINAL_SCENES, TERMINAL_SVG_PATH, terminalDemoSvg } =
      (await import(path.join(repoRoot, "docs-site/terminal-demo.ts"))) as {
        TERMINAL_SCENES: ReadonlyArray<{ name: string }>;
        TERMINAL_SVG_PATH: string;
        terminalDemoSvg: () => string;
      };
    // The README cannot run scripts, so it shows a committed animated SVG.
    // Regenerate it with `bun run docs:terminal-demo` after editing a scene.
    expect(readFileSync(path.join(repoRoot, TERMINAL_SVG_PATH), "utf8")).toBe(
      terminalDemoSvg(),
    );
    expect(readFileSync(path.join(repoRoot, "README.md"), "utf8")).toContain(
      `<img src="${TERMINAL_SVG_PATH}"`,
    );

    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-demo-"));
    try {
      expect(runDocsSite(out).status).toBe(0);
      const index = readFileSync(path.join(out, "index.html"), "utf8");
      expect(index).toContain("data-terminal-demo");
      const tabs = [...index.matchAll(/class="kd-tab"[^>]*>([^<]+)</g)];
      expect(tabs.map((match) => match[1])).toEqual(
        TERMINAL_SCENES.map((scene) => scene.name),
      );
      // The hero links the live report; the invented example ledger is gone.
      expect(index).toContain(
        'href="kibi-report/" data-umami-event="cta-click" data-umami-event-target="hero-live-report">See Kibi&rsquo;s live report</a>',
      );
      expect(index).not.toContain('class="ledger"');
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("renders repository docs beside the health report and fails on a broken internal link", () => {
    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-"));
    try {
      const built = runDocsSite(out);
      expect(built.status).toBe(0);
      const index = readFileSync(path.join(out, "index.html"), "utf8");
      expect(index).toContain(
        "Requirements your agent maintains, backed by fresh tests.",
      );
      const workflow = readFileSync(
        path.join(repoRoot, ".github/workflows/pages.yml"),
        "utf8",
      );
      // The site owns the Pages root; the report is namespaced beside it.
      expect(workflow).toContain(
        "bun run docs:site -- --out pages --branch master\n",
      );
      expect(workflow.indexOf("--out pages")).toBeLessThan(
        workflow.indexOf("mkdir -p pages/kibi-report"),
      );
      expect(index).toContain('href="kibi-report/"');
      // The agent setup prompt is the selected tab; manual installs follow it.
      const tabs = [
        ...index.matchAll(/class="pm-tab"[^>]*data-pm="([a-z]+)"/g),
      ];
      expect(tabs.map((match) => match[1])).toEqual([
        "agent",
        "npm",
        "pnpm",
        "yarn",
      ]);
      expect(index).toMatch(/id="pm-tab-agent"[^>]*aria-selected="true"/);
      const agentPanel =
        /id="pm-panel-agent"[^>]*>[\s\S]*?<code>([\s\S]*?)<\/code>/.exec(index);
      expect(agentPanel?.[1]).toContain("kibi skills load kibi-bootstrap");
    } finally {
      rmSync(out, { recursive: true, force: true });
    }

    const welcome = "docs-site/content/welcome.md";
    const original = readFileSync(path.join(repoRoot, welcome), "utf8");
    const brokenOut = mkdtempSync(
      path.join(tmpdir(), "kibi-docs-site-broken-"),
    );
    const brokenRoot = mkdtempSync(
      path.join(tmpdir(), "kibi-docs-site-broken-src-"),
    );
    try {
      mirrorRepoWith(brokenRoot, {
        [welcome]: `${original}\n\n[missing](does-not-exist.md)\n`,
      });
      const broken = runDocsSite(brokenOut, ["--source-root", brokenRoot]);
      expect(broken.status).toBe(1);
      const output = `${broken.stdout}\n${broken.stderr}`;
      expect(output).toContain("Broken documentation links");
      expect(output).toContain("does-not-exist.md");
    } finally {
      rmSync(brokenRoot, { recursive: true, force: true });
      rmSync(brokenOut, { recursive: true, force: true });
    }
  });

  test("Pages deploys only from master, with a proof report of the same tree", () => {
    type Step = {
      name?: string;
      uses?: string;
      with?: Record<string, unknown>;
    };
    type Workflow = {
      on: { push?: { branches?: string[] } };
      jobs: Record<string, { if?: string; needs?: string; steps?: Step[] }>;
    };
    const read = (name: string) =>
      readFileSync(path.join(repoRoot, ".github/workflows", name), "utf8");
    const pages = Bun.YAML.parse(read("pages.yml")) as Workflow;
    // The public site matches the release, not unreleased develop work.
    expect(pages.on.push?.branches).toEqual(["master"]);
    expect(pages.jobs.build?.if).toBe(
      "${{ github.ref == 'refs/heads/master' }}",
    );
    expect(pages.jobs.deploy?.needs).toBe("build");
    // The report it publishes is develop's proof of master's exact tree.
    const build = JSON.stringify(pages.jobs.build?.steps);
    expect(build).toContain("HEAD^{tree}");
    expect(build).toContain("event=push -f branch=develop -f status=success");
    expect(build).toContain('artifact=\\"kibi-pages-report\\"');
    // A documentation-only pull request into master publishes the report its
    // own proof run named after the tree it proved, and only that tree.
    expect(build).toContain('artifact=\\"kibi-pages-report-$tree\\"');
    expect(build).toContain(
      '.event == \\"pull_request\\" and .conclusion == \\"success\\"',
    );
    expect(build).toContain('"name":"${{ steps.source.outputs.artifact }}"');
    // No other workflow deploys Pages; proof runs only keep the report.
    const proof = read("proof.yml");
    expect(proof).not.toContain("actions/deploy-pages");
    expect(proof).not.toContain("upload-pages-artifact");
    expect(proof).toContain("name: kibi-pages-report\n");
    expect(proof).toContain(
      "name: kibi-pages-report-${{ steps.pages-tree.outputs.tree }}\n",
    );
    expect(proof).toContain("github.base_ref == 'master'");
    expect(proof).toContain(`echo "tree=$(git rev-parse 'HEAD^{tree}')"`);
  });

  test("every page publishes a large link preview whose URLs share the published origin", async () => {
    // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
    const { PUBLISHED_SITE_ORIGIN } = (await import(
      path.join(repoRoot, "docs-site/catalog.ts")
    )) as { PUBLISHED_SITE_ORIGIN: string };
    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-preview-"));
    try {
      expect(runDocsSite(out).status).toBe(0);
      const image = `${PUBLISHED_SITE_ORIGIN}/og-image.png`;
      for (const [page, url] of [
        ["index.html", `${PUBLISHED_SITE_ORIGIN}/`],
        [
          "guide/quick-start.html",
          `${PUBLISHED_SITE_ORIGIN}/guide/quick-start.html`,
        ],
        ["reference/cli.html", `${PUBLISHED_SITE_ORIGIN}/reference/cli.html`],
      ] as const) {
        const html = readFileSync(path.join(out, page), "utf8");
        const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
        const description = /<meta name="description" content="([^"]*)">/.exec(
          html,
        )?.[1];
        expect(title, page).toBeTruthy();
        expect(description, page).toBeTruthy();
        for (const tag of [
          `<link rel="canonical" href="${url}">`,
          `<meta property="og:url" content="${url}">`,
          `<meta property="og:title" content="${title}">`,
          `<meta property="og:description" content="${description}">`,
          `<meta property="og:image" content="${image}">`,
          '<meta property="og:image:width" content="1200">',
          '<meta property="og:image:height" content="630">',
          '<meta name="twitter:card" content="summary_large_image">',
          `<meta name="twitter:title" content="${title}">`,
          `<meta name="twitter:image" content="${image}">`,
        ]) {
          expect(html.split(tag).length - 1, `${page}: ${tag}`).toBe(1);
        }
      }
      // The landing title names what Kibi is, not just the brand.
      expect(readFileSync(path.join(out, "index.html"), "utf8")).toContain(
        "<title>Kibi · Requirements framework for AI coding agents</title>",
      );

      // The image ships beside the pages as a 1200x630 PNG.
      const png = readFileSync(path.join(out, "og-image.png"));
      expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }

    // A preview image of another size would contradict the declared
    // og:image dimensions, so the build refuses it.
    const image = "assets/og-image.png";
    const original = readFileSync(path.join(repoRoot, image));
    const resized = Buffer.from(original);
    resized.writeUInt32BE(2400, 16);
    resized.writeUInt32BE(1260, 20);
    const refusedOut = mkdtempSync(
      path.join(tmpdir(), "kibi-docs-site-preview-size-"),
    );
    const refusedRoot = mkdtempSync(
      path.join(tmpdir(), "kibi-docs-site-preview-src-"),
    );
    try {
      mirrorRepoWith(refusedRoot, { [image]: resized });
      const refused = runDocsSite(refusedOut, ["--source-root", refusedRoot]);
      expect(refused.status).toBe(1);
      expect(refused.stderr).toContain(
        "Link-preview image assets/og-image.png must be a 1200x630 PNG; found 2400x1260.",
      );
    } finally {
      rmSync(refusedRoot, { recursive: true, force: true });
      rmSync(refusedOut, { recursive: true, force: true });
    }
  });

  test("publishes a sitemap and robots.txt that list only published pages under the published origin", async () => {
    // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
    const { DOCS, PUBLISHED_SITE_ORIGIN, sitePagePath } = (await import(
      path.join(repoRoot, "docs-site/catalog.ts")
    )) as {
      DOCS: ReadonlyArray<{ section: string; slug: string }>;
      PUBLISHED_SITE_ORIGIN: string;
      sitePagePath: (page: { section: string; slug: string }) => string;
    };
    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-sitemap-"));
    try {
      expect(runDocsSite(out).status).toBe(0);
      const sitemap = readFileSync(path.join(out, "sitemap.xml"), "utf8");
      expect(
        sitemap.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'),
      ).toBe(true);
      expect(sitemap).toContain(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      );
      const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
        (match) => match[1],
      );
      expect(locs).toEqual([
        `${PUBLISHED_SITE_ORIGIN}/`,
        ...DOCS.map((page) => `${PUBLISHED_SITE_ORIGIN}/${sitePagePath(page)}`),
        `${PUBLISHED_SITE_ORIGIN}/llms.txt`,
      ]);
      // llms-full.txt and llms-reference.txt are reached from llms.txt, which
      // the sitemap lists; they are companions, not pages of their own.
      expect(sitemap).not.toContain("llms-full.txt");
      expect(sitemap).not.toContain("llms-reference.txt");
      // Every listed page exists in the build.
      for (const loc of locs) {
        const rel = loc.slice(PUBLISHED_SITE_ORIGIN.length + 1) || "index.html";
        expect(readFileSync(path.join(out, rel)).length, loc).toBeGreaterThan(
          0,
        );
      }
      expect(readFileSync(path.join(out, "robots.txt"), "utf8")).toBe(
        `User-agent: *\nAllow: /\n\nSitemap: ${PUBLISHED_SITE_ORIGIN}/sitemap.xml\n`,
      );
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("builds without analytics by default and loads Umami scoped to the published host when given a website ID", () => {
    const id = "197fb489-cdd4-4d95-ae8a-119dc6422a45";
    const plain = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-plain-"));
    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-analytics-"));
    try {
      expect(runDocsSite(plain).status).toBe(0);
      const plainIndex = readFileSync(path.join(plain, "index.html"), "utf8");
      expect(plainIndex).not.toContain("cloud.umami.is");
      expect(plainIndex).not.toContain("Umami analytics");

      expect(runDocsSite(out, ["--umami-website-id", id]).status).toBe(0);
      const tag = `<script defer src="https://cloud.umami.is/script.js" data-website-id="${id}" data-domains="getkibi.dev" data-do-not-track="true" data-performance="true"></script>`;
      for (const page of [
        "index.html",
        "guide/quick-start.html",
        "reference/cli.html",
      ]) {
        const html = readFileSync(path.join(out, page), "utf8");
        expect(html.split(tag).length - 1, page).toBe(1);
        expect(html, page).toContain('data-umami-event="github-click"');
      }
      const index = readFileSync(path.join(out, "index.html"), "utf8");
      expect(index).toContain(
        'href="guide/quick-start.html" data-umami-event="cta-click" data-umami-event-target="install"',
      );
      // Copy and tab clicks report through the client script, which stays a no-op without Umami.
      expect(index).toContain('track("install-copy", { method: panel })');
      expect(index).toContain('track("install-tab"');

      const workflow = readFileSync(
        path.join(repoRoot, ".github/workflows/pages.yml"),
        "utf8",
      );
      expect(workflow).toContain(`KIBI_UMAMI_WEBSITE_ID: ${id}\n`);

      const invalid = runDocsSite(out, ["--umami-website-id", '"><script>']);
      expect(invalid.status).toBe(1);
      expect(invalid.stderr).toContain("Invalid Umami website ID");
    } finally {
      rmSync(plain, { recursive: true, force: true });
      rmSync(out, { recursive: true, force: true });
    }
  });

  test("the README shows the FenceBench outcomes chart and the DolphinBench chart, not the scatter chart", async () => {
    const { BENCHMARKS_OUTCOMES_PNG_PATH, BENCHMARKS_PNG_PATH } = (await import(
      path.join(repoRoot, "docs-site/benchmarks-chart.ts")
    )) as { BENCHMARKS_OUTCOMES_PNG_PATH: string; BENCHMARKS_PNG_PATH: string };
    const readme = readFileSync(path.join(repoRoot, "README.md"), "utf8");
    expect(readme).toContain(`<img src="${BENCHMARKS_OUTCOMES_PNG_PATH}"`);
    expect(readme).not.toContain(`<img src="${BENCHMARKS_PNG_PATH}"`);
    expect(readme).toContain('<img src="assets/benchmarks-dolphinbench.png"');
    expect(readme).toContain("https://getkibi.dev/guide/benchmarks.html");
    // Kibi's DolphinBench run used a different model, harness and judge than
    // the leaderboard runs it is plotted against; the README must say so.
    expect(readme).toContain("Not a like-for-like comparison.");
    const png = readFileSync(
      path.join(repoRoot, "assets/benchmarks-dolphinbench.png"),
    );
    expect(png.subarray(1, 4).toString("latin1")).toBe("PNG");
  });

  test("publishes the benchmarks page and landing chart with matching standalone assets", async () => {
    // Loaded at runtime: docs-site/ sits outside this package's tsconfig rootDir.
    const {
      BENCHMARKS_OUTCOMES_PNG_PATH,
      BENCHMARKS_OUTCOMES_SVG_PATH,
      BENCHMARKS_PNG_PATH,
      BENCHMARKS_SHARE_HEIGHT,
      BENCHMARKS_SHARE_WIDTH,
      BENCHMARKS_SVG_PATH,
      benchmarksChartSvg,
      benchmarksOutcomesChartSvg,
      benchmarksOutcomesShareSvg,
      benchmarksShareSvg,
      writeBenchmarksShareSvg,
    } = (await import(
      path.join(repoRoot, "docs-site/benchmarks-chart.ts")
    )) as {
      BENCHMARKS_OUTCOMES_PNG_PATH: string;
      BENCHMARKS_OUTCOMES_SVG_PATH: string;
      BENCHMARKS_PNG_PATH: string;
      BENCHMARKS_SHARE_HEIGHT: number;
      BENCHMARKS_SHARE_WIDTH: number;
      BENCHMARKS_SVG_PATH: string;
      benchmarksChartSvg: () => string;
      benchmarksOutcomesChartSvg: () => string;
      benchmarksOutcomesShareSvg: (root?: string) => string;
      benchmarksShareSvg: (root?: string) => string;
      writeBenchmarksShareSvg: (root?: string) => string;
    };
    const inlineScatterSvg = benchmarksChartSvg();
    expect(inlineScatterSvg).toContain("var(--panel)");
    expect(inlineScatterSvg).toContain("var(--ice)");
    expect(inlineScatterSvg).toContain("35/44");
    expect(inlineScatterSvg).toContain("80%");

    const inlineOutcomesSvg = benchmarksOutcomesChartSvg();
    expect(inlineOutcomesSvg).toContain("var(--panel)");
    expect(inlineOutcomesSvg).toContain("var(--contradiction)");
    expect(inlineOutcomesSvg).toContain("35 / 9");
    expect(inlineOutcomesSvg).toContain("~136k");

    const expectedShareSvg = benchmarksShareSvg(repoRoot);
    const expectedOutcomesShareSvg = benchmarksOutcomesShareSvg(repoRoot);
    for (const [svgPath, pngPath, expectedSvg] of [
      [BENCHMARKS_SVG_PATH, BENCHMARKS_PNG_PATH, expectedShareSvg],
      [
        BENCHMARKS_OUTCOMES_SVG_PATH,
        BENCHMARKS_OUTCOMES_PNG_PATH,
        expectedOutcomesShareSvg,
      ],
    ] as const) {
      const svg = readFileSync(path.join(repoRoot, svgPath), "utf8");
      expect(svg, svgPath).toBe(expectedSvg);
      expect(svg, svgPath).not.toContain("var(");
      const png = readFileSync(path.join(repoRoot, pngPath));
      expect(png.subarray(1, 4).toString("latin1"), pngPath).toBe("PNG");
      expect(png.readUInt32BE(16), pngPath).toBe(BENCHMARKS_SHARE_WIDTH);
      expect(png.readUInt32BE(20), pngPath).toBe(BENCHMARKS_SHARE_HEIGHT);
    }

    const writeRoot = mkdtempSync(
      path.join(tmpdir(), "kibi-docs-site-bench-write-"),
    );
    try {
      mkdirSync(path.join(writeRoot, "assets"), { recursive: true });
      for (const mark of ["assets/logo.svg", "assets/wordmark.svg"]) {
        symlinkSync(path.join(repoRoot, mark), path.join(writeRoot, mark));
      }
      expect(writeBenchmarksShareSvg(writeRoot)).toBe(
        path.join(writeRoot, BENCHMARKS_SVG_PATH),
      );
      expect(
        readFileSync(path.join(writeRoot, BENCHMARKS_SVG_PATH), "utf8"),
      ).toBe(expectedShareSvg);
      expect(
        readFileSync(
          path.join(writeRoot, BENCHMARKS_OUTCOMES_SVG_PATH),
          "utf8",
        ),
      ).toBe(expectedOutcomesShareSvg);
    } finally {
      rmSync(writeRoot, { recursive: true, force: true });
    }

    const out = mkdtempSync(path.join(tmpdir(), "kibi-docs-site-bench-"));
    try {
      const built = runDocsSite(out);
      expect(built.status).toBe(0);
      const index = readFileSync(path.join(out, "index.html"), "utf8");
      const section = /<section class="benchmarks" id="benchmarks">[\s\S]*?<\/section>/.exec(
        index,
      )?.[0];
      expect(section).toBeTruthy();
      expect(section).toContain(inlineScatterSvg);
      expect(section).toContain(inlineOutcomesSvg);
      expect(section).toContain('href="guide/benchmarks.html"');

      const bench = readFileSync(path.join(out, "guide/benchmarks.html"), "utf8");
      expect(bench).toContain("<svg ");
      expect(bench).toContain("35/44");
      expect(bench).toContain("80%");
      expect(bench).toContain('id="methodology-and-limits"');

      const compare = readFileSync(path.join(out, "guide/compare.html"), "utf8");
      expect(compare).toContain('href="benchmarks.html"');
      for (const tool of ["hindsight", "mem0", "tortoise", "basic-memory", "beads"]) {
        expect(compare.toLowerCase()).not.toContain(tool);
      }

      const sitemap = readFileSync(path.join(out, "sitemap.xml"), "utf8");
      expect(sitemap).toContain("guide/benchmarks.html");
      const llms = readFileSync(path.join(out, "llms.txt"), "utf8");
      expect(llms).toContain("guide/benchmarks.html");
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

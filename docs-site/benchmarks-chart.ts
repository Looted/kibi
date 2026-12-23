/**
 * FenceBench accuracy-versus-output-tokens scatter chart.
 *
 * Single source of truth for both the landing page's inline chart (CSS custom
 * properties so dark mode and light print mode both work) and the standalone
 * shareable 1200x630 social image committed at
 * `assets/benchmarks-fencebench.svg` (resolved hex colors, canonical mark
 * geometry inlined, no CSS variable or network dependencies).
 *
 * Data matches `docs-site/content/benchmarks.md`:
 * FenceBench full-page round (Papra, 10 arms x 9 multi-step arcs x 5 attempts
 * = 450 runs; 446 valid runs, qwen4-35b-a3b via OpenCode 2.4.4, Kibi
 * 2026.12.3).
 *
 * Regenerate `assets/benchmarks-fencebench.svg` with:
 *   bun docs-site/benchmarks-chart.ts
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

type BenchmarkArm = {
  id: string;
  label: string;
  passed: number;
  total: number;
  medianOutputTokensK: number;
  tokensLabel: string;
  highlight?: boolean;
  /** Direct label placement in data units (tokens in k, pass rate in %). */
  labelPos: {
    tokK: number;
    pct: number;
    anchor: "start" | "middle" | "end";
  };
};

export const BENCHMARKS_SVG_PATH = "assets/benchmarks-fencebench.svg";
export const BENCHMARKS_PNG_PATH = "assets/benchmarks-fencebench.png";
export const BENCHMARKS_OUTCOMES_SVG_PATH =
  "assets/benchmarks-fencebench-outcomes.svg";
export const BENCHMARKS_OUTCOMES_PNG_PATH =
  "assets/benchmarks-fencebench-outcomes.png";
export const BENCHMARKS_SHARE_WIDTH = 1200;
export const BENCHMARKS_SHARE_HEIGHT = 630;

const FENCEBENCH_RESULTS: readonly BenchmarkArm[] = [
  {
    id: "kibi",
    label: "Kibi",
    passed: 35,
    total: 44,
    medianOutputTokensK: 108.52,
    tokensLabel: "108.5k",
    highlight: true,
    labelPos: { tokK: 105.5, pct: 80.5, anchor: "end" },
  },
  {
    id: "hindsight",
    label: "Hindsight",
    passed: 11,
    total: 45,
    medianOutputTokensK: 20.14,
    tokensLabel: "~20k",
    labelPos: { tokK: 18.6, pct: 27.5, anchor: "end" },
  },
  {
    id: "comments",
    label: "Code Comments",
    passed: 10,
    total: 44,
    medianOutputTokensK: 21.42,
    tokensLabel: "~21k",
    labelPos: { tokK: 23.2, pct: 25.8, anchor: "start" },
  },
  {
    id: "docs",
    label: "Docs",
    passed: 7,
    total: 45,
    medianOutputTokensK: 33.1,
    tokensLabel: "~33k",
    labelPos: { tokK: 35.0, pct: 17.5, anchor: "start" },
  },
  {
    id: "tortoise",
    label: "Tortoise",
    passed: 6,
    total: 45,
    medianOutputTokensK: 29.1,
    tokensLabel: "~29k",
    labelPos: { tokK: 31.2, pct: 19.4, anchor: "end" },
  },
  {
    id: "agents-md",
    label: "AGENTS.md",
    passed: 5,
    total: 44,
    medianOutputTokensK: 17.1,
    tokensLabel: "~17k",
    labelPos: { tokK: 15.2, pct: 11.4, anchor: "end" },
  },
  {
    id: "beads",
    label: "Beads",
    passed: 5,
    total: 45,
    medianOutputTokensK: 33.18,
    tokensLabel: "~33k",
    labelPos: { tokK: 31.8, pct: 4.5, anchor: "start" },
  },
  {
    id: "basic-memory",
    label: "Basic Memory",
    passed: 5,
    total: 45,
    medianOutputTokensK: 34.04,
    tokensLabel: "~34k",
    labelPos: { tokK: 36.0, pct: 10.8, anchor: "start" },
  },
  {
    id: "mem0",
    label: "Mem0",
    passed: 5,
    total: 45,
    medianOutputTokensK: 24.94,
    tokensLabel: "~25k",
    labelPos: { tokK: 24.9, pct: 4.5, anchor: "middle" },
  },
  {
    id: "none",
    label: "None",
    passed: 1,
    total: 44,
    medianOutputTokensK: 17.02,
    tokensLabel: "~17k",
    labelPos: { tokK: 15.2, pct: 2.3, anchor: "end" },
  },
];

type Palette = {
  deep: string;
  panel: string;
  rail: string;
  mist: string;
  snow: string;
  ice: string;
  signal: string;
  contradiction: string;
  sans: string;
  mono: string;
};

const CSS_VAR_PALETTE: Palette = {
  deep: "var(--deep)",
  panel: "var(--panel)",
  rail: "var(--rail)",
  mist: "var(--mist)",
  snow: "var(--snow)",
  ice: "var(--ice)",
  signal: "var(--signal)",
  contradiction: "var(--contradiction)",
  sans: "var(--sans)",
  mono: "var(--mono)",
};

/** Brand tokens from docs/brand-guide.md (no proven green: 80% is not full proof). */
const STATIC_PALETTE: Palette = {
  deep: "#111318",
  panel: "#191c22",
  rail: "#34434f",
  mist: "#aab8c2",
  snow: "#f4f8fb",
  ice: "#a2d3f4",
  signal: "#3e8ed6",
  contradiction: "#f07178",
  sans: "'Inter','Ubuntu Sans','Liberation Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif",
  mono: "'JetBrains Mono','Ubuntu Sans Mono','DejaVu Sans Mono',ui-monospace,'SF Mono',Menlo,Consolas,monospace",
};

const MAX_TOKENS_K = 120;
const Y_TICKS = [0, 20, 40, 60, 80, 100] as const;
const X_TICKS = [0, 20, 40, 60, 80, 100, 120] as const;

function fmt(n: number): string {
  return n.toFixed(1).replace(/\.0$/, "");
}

function xml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

type PlotSpec = {
  left: number;
  top: number;
  width: number;
  height: number;
  tickSize: number;
  axisTitleSize: number;
  labelSize: number;
  kibiLabelSize: number;
  kibiSubSize: number;
  dotR: number;
  kibiR: number;
  kibiHaloR: number;
  yTickOffset: number;
  yTitleX: number;
  xTickOffset: number;
  xTitleOffset: number;
};

function renderPlot(spec: PlotSpec, p: Palette): string {
  const sx = (tokK: number) => spec.left + (tokK / MAX_TOKENS_K) * spec.width;
  const sy = (pct: number) => spec.top + ((100 - pct) / 100) * spec.height;
  const right = spec.left + spec.width;
  const bottom = spec.top + spec.height;

  const gridLines = Y_TICKS.map((tick) => {
    const y = sy(tick);
    const dash = tick === 0 ? "" : ' stroke-dasharray="3 4"';
    const op = tick === 0 ? "0.9" : "0.45";
    return `<line x1="${fmt(spec.left)}" y1="${fmt(y)}" x2="${fmt(right)}" y2="${fmt(y)}" stroke="${p.rail}" stroke-opacity="${op}" stroke-width="1"${dash}/>`;
  }).join("\n    ");

  const yLabels = Y_TICKS.map(
    (tick) =>
      `<text x="${fmt(spec.left - spec.yTickOffset)}" y="${fmt(sy(tick) + spec.tickSize * 0.35)}" text-anchor="end">${tick}%</text>`,
  ).join("\n    ");

  const xTicks = X_TICKS.map((tick) => {
    const x = sx(tick);
    const mark =
      tick === 0
        ? ""
        : `<line x1="${fmt(x)}" y1="${fmt(bottom)}" x2="${fmt(x)}" y2="${fmt(bottom + 5)}" stroke="${p.rail}" stroke-width="1"/>`;
    return `${mark}<text x="${fmt(x)}" y="${fmt(bottom + spec.xTickOffset)}" text-anchor="middle">${tick}k</text>`;
  }).join("\n    ");

  const dots: string[] = [];
  const labels: string[] = [];

  for (const arm of FENCEBENCH_RESULTS) {
    const pct = (arm.passed / arm.total) * 100;
    const pctRounded = Math.round(pct);
    const cx = sx(arm.medianOutputTokensK);
    const cy = sy(pct);

    if (arm.highlight) {
      dots.push(
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${spec.kibiHaloR}" fill="${p.signal}" fill-opacity="0.16" stroke="${p.signal}" stroke-width="1.5"/>`,
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${spec.kibiR}" fill="${p.ice}" stroke="${p.panel}" stroke-width="2"/>`,
      );
      const tx = cx - spec.kibiHaloR - 12;
      labels.push(
        `<text x="${fmt(tx)}" y="${fmt(cy - 3)}" fill="${p.snow}" font-family="${p.sans}" font-size="${spec.kibiLabelSize}" font-weight="700" text-anchor="end">${xml(arm.label)} · ${pctRounded}%</text>`,
        `<text x="${fmt(tx)}" y="${fmt(cy + spec.kibiSubSize + 3)}" fill="${p.ice}" font-family="${p.mono}" font-size="${spec.kibiSubSize}" text-anchor="end">${arm.passed}/${arm.total} · ${xml(arm.tokensLabel)} tokens</text>`,
      );
      continue;
    }

    dots.push(
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${spec.dotR}" fill="${p.mist}" stroke="${p.panel}" stroke-width="1.5"/>`,
    );
    const lx = sx(arm.labelPos.tokK);
    const ly = sy(arm.labelPos.pct);
    labels.push(
      `<text x="${fmt(lx)}" y="${fmt(ly + spec.labelSize * 0.35)}" fill="${p.mist}" font-family="${p.mono}" font-size="${spec.labelSize}" text-anchor="${arm.labelPos.anchor}">${xml(arm.label)} ${pctRounded}%</text>`,
    );
  }

  return `<!-- Grid and axes -->
  <g>
    ${gridLines}
    <line x1="${fmt(spec.left)}" y1="${fmt(spec.top)}" x2="${fmt(spec.left)}" y2="${fmt(bottom)}" stroke="${p.rail}" stroke-opacity="0.9" stroke-width="1"/>
  </g>
  <g fill="${p.mist}" font-family="${p.mono}" font-size="${spec.tickSize}">
    ${yLabels}
    ${xTicks}
  </g>
  <text x="${fmt(spec.left + spec.width / 2)}" y="${fmt(bottom + spec.xTitleOffset)}" fill="${p.mist}" font-family="${p.sans}" font-size="${spec.axisTitleSize}" text-anchor="middle">Median agent output tokens per run</text>
  <text x="${fmt(spec.yTitleX)}" y="${fmt(spec.top + spec.height / 2)}" fill="${p.mist}" font-family="${p.sans}" font-size="${spec.axisTitleSize}" text-anchor="middle" transform="rotate(-90 ${fmt(spec.yTitleX)} ${fmt(spec.top + spec.height / 2)})">Pass rate (% of valid runs)</text>
  <!-- Data points -->
  <g>
    ${dots.join("\n    ")}
  </g>
  <!-- Labels -->
  <g>
    ${labels.join("\n    ")}
  </g>`;
}

const BENCHMARKS_ARIA_LABEL =
  "Scatter plot comparing pass rate and median agent output tokens across ten setups on FenceBench (446 valid runs, Papra, qwen4-35b-a3b via OpenCode 2.4.4, Kibi 2026.12.3). Kibi passed 35 of 44 runs (80%, 95% CI 65–89%) at 108.5k median output tokens. Hindsight 24%, Code Comments 23%, Docs 16%, Tortoise 13%, AGENTS.md 11%, Beads 11%, Basic Memory 11%, Mem0 11%, and None 2% all ran between 17k and 34k median output tokens.";

/** Inline landing-page scatter chart using theme CSS tokens (supports print mode). */
export function benchmarksChartSvg(): string {
  const width = 920;
  const height = 432;
  const p = CSS_VAR_PALETTE;
  const plot = renderPlot(
    {
      left: 74,
      top: 30,
      width: 806,
      height: 328,
      tickSize: 11.5,
      axisTitleSize: 12.5,
      labelSize: 11.5,
      kibiLabelSize: 14,
      kibiSubSize: 11.5,
      dotR: 5,
      kibiR: 7,
      kibiHaloR: 12.5,
      yTickOffset: 10,
      yTitleX: 22,
      xTickOffset: 20,
      xTitleOffset: 48,
    },
    p,
  );
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${xml(BENCHMARKS_ARIA_LABEL)}">
  <title>FenceBench pass rate versus median agent output tokens (446 valid runs)</title>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${p.panel}" stroke="${p.rail}"/>
  ${plot}
</svg>`;
}

function inlineMark(
  svgSource: string,
  attrs: { x: number; y: number; width: number; height: number },
): string {
  const viewBox = /viewBox="([^"]+)"/.exec(svgSource)?.[1];
  const inner = svgSource
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "")
    .trim();
  if (!viewBox) throw new Error("Canonical mark SVG is missing viewBox");
  return `<svg x="${attrs.x}" y="${attrs.y}" width="${attrs.width}" height="${attrs.height}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" fill="none">${inner}</svg>`;
}

/**
 * Standalone 1200x630 social-media SVG with resolved brand hex colors and
 * canonical mark geometry inlined (safe for X, LinkedIn, GitHub, and offline
 * viewing without site CSS).
 */
export function benchmarksShareSvg(
  repoRoot = path.resolve(import.meta.dir, ".."),
): string {
  const p = STATIC_PALETTE;
  const W = BENCHMARKS_SHARE_WIDTH;
  const H = BENCHMARKS_SHARE_HEIGHT;
  const logoRaw = readFileSync(path.join(repoRoot, "assets/logo.svg"), "utf8");
  const wordmarkRaw = readFileSync(
    path.join(repoRoot, "assets/wordmark.svg"),
    "utf8",
  );
  const logo = inlineMark(logoRaw, { x: 52, y: 28, width: 38, height: 38 });
  const wordmark = inlineMark(wordmarkRaw, {
    x: 100,
    y: 33,
    width: 78,
    height: 29,
  });

  const plot = renderPlot(
    {
      left: 112,
      top: 162,
      width: 1004,
      height: 356,
      tickSize: 13,
      axisTitleSize: 13.5,
      labelSize: 12.5,
      kibiLabelSize: 16,
      kibiSubSize: 12.5,
      dotR: 5.5,
      kibiR: 7.5,
      kibiHaloR: 13.5,
      yTickOffset: 12,
      yTitleX: 56,
      xTickOffset: 22,
      xTitleOffset: 48,
    },
    p,
  );

  // Subtle background rail lines matching assets/og-image.html's visual family.
  const gridLines = [
    ...Array.from(
      { length: 21 },
      (_, i) =>
        `<line x1="0" y1="${i * 30}" x2="${W}" y2="${i * 30}" stroke="${p.rail}" stroke-opacity="0.16" stroke-width="1"/>`,
    ),
    ...Array.from(
      { length: 10 },
      (_, i) =>
        `<line x1="${(i + 1) * 120}" y1="0" x2="${(i + 1) * 120}" y2="${H}" stroke="${p.rail}" stroke-opacity="0.1" stroke-width="1"/>`,
    ),
  ].join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xml(BENCHMARKS_ARIA_LABEL)}">
  <title>Kibi FenceBench Results: Pass rate versus median agent output tokens</title>
  <defs>
    <radialGradient id="bench-glow" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="${p.signal}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${p.deep}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${p.deep}"/>
  <g aria-hidden="true">
    ${gridLines}
  </g>
  <rect width="${W}" height="${H}" fill="url(#bench-glow)"/>
  <!-- Header -->
  ${logo}
  ${wordmark}
  <text x="${W - 52}" y="52" fill="${p.ice}" font-family="${p.mono}" font-size="13" letter-spacing="1.2" text-anchor="end"><tspan font-size="9.5" dy="-1.5">●</tspan><tspan dy="1.5">  BENCHMARKS · FENCEBENCH · 446 VALID RUNS</tspan></text>
  <text x="52" y="101" fill="${p.snow}" font-family="${p.sans}" font-size="30" font-weight="700" letter-spacing="-0.6">Pass rate vs. median agent output tokens</text>
  <text x="52" y="125" fill="${p.mist}" font-family="${p.sans}" font-size="14.5">Papra (9 multi-step arcs × 5 attempts) · qwen4-35b-a3b via OpenCode 2.4.4 · Kibi 2026.12.3</text>
  <!-- Chart panel -->
  <rect x="34" y="142" width="${W - 68}" height="436" rx="12" fill="${p.panel}" stroke="${p.rail}"/>
  ${plot}
  <!-- Footer -->
  <text x="52" y="606" fill="${p.ice}" font-family="${p.mono}" font-size="13">getkibi.dev/guide/benchmarks.html</text>
  <text x="${W - 52}" y="606" fill="${p.mist}" font-family="${p.sans}" font-size="12.5" text-anchor="end">In-sample arcs for Kibi · other setups ran as shipped</text>
</svg>
`;
}

const BENCHMARKS_OUTCOMES_ARIA_LABEL =
  "Stacked horizontal bar chart of passed versus failed runs across ten setups on FenceBench (446 valid runs, Papra, qwen4-35b-a3b via OpenCode 2.4.4, Kibi 2026.12.3), with estimated output tokens per passing run. Kibi passed 35 and failed 9 (~136k tokens/pass); Hindsight passed 11 and failed 34 (~82k); Code Comments passed 10 and failed 34 (~94k); Docs passed 7 and failed 38 (~213k); Tortoise passed 6 and failed 39 (~218k); AGENTS.md passed 5 and failed 39 (~150k); Beads passed 5 and failed 40 (~299k); Basic Memory passed 5 and failed 40 (~306k); Mem0 passed 5 and failed 40 (~224k); None passed 1 and failed 43 (~749k).";

type OutcomesSpec = {
  labelX: number;
  barX: number;
  barWidth: number;
  top: number;
  rowH: number;
  barH: number;
  countX: number;
  costX: number;
  headerY: number;
  fontSize: number;
  headerSize: number;
  legendX: number;
  legendY: number;
};

function renderOutcomesPlot(spec: OutcomesSpec, p: Palette): string {
  const maxTotal = 45;
  const rows = FENCEBENCH_RESULTS.map((arm, idx) => {
    const failed = arm.total - arm.passed;
    const passRate = arm.passed / arm.total;
    const tokPerPass = Math.round(arm.medianOutputTokensK / passRate);
    const y = spec.top + idx * spec.rowH;
    const barY = y + (spec.rowH - spec.barH) / 2;
    const textY = y + spec.rowH / 2 + spec.fontSize * 0.35;
    const gap = 2;
    const totalW = (arm.total / maxTotal) * spec.barWidth;
    const passW = Math.max(4, (arm.passed / maxTotal) * spec.barWidth);
    const failX = spec.barX + passW + gap;
    const failW = Math.max(0, totalW - passW - gap);
    const nameFill = arm.highlight ? p.snow : p.mist;
    const nameWeight = arm.highlight ? ' font-weight="700"' : "";
    const passFill = arm.highlight ? p.ice : p.signal;
    const passOp = arm.highlight ? "1" : "0.85";
    const costFill = arm.highlight ? p.ice : p.mist;
    return `<g>
      <text x="${fmt(spec.labelX)}" y="${fmt(textY)}" fill="${nameFill}" font-family="${p.mono}" font-size="${spec.fontSize}"${nameWeight} text-anchor="end">${xml(arm.label)}</text>
      <rect x="${fmt(spec.barX)}" y="${fmt(barY)}" width="${fmt(passW)}" height="${fmt(spec.barH)}" rx="3" fill="${passFill}" fill-opacity="${passOp}"/>
      <rect x="${fmt(failX)}" y="${fmt(barY)}" width="${fmt(failW)}" height="${fmt(spec.barH)}" rx="3" fill="${p.contradiction}" fill-opacity="0.28" stroke="${p.contradiction}" stroke-opacity="0.55" stroke-width="1"/>
      <text x="${fmt(spec.countX)}" y="${fmt(textY)}" fill="${nameFill}" font-family="${p.mono}" font-size="${spec.fontSize}"${nameWeight} text-anchor="end">${arm.passed} / ${failed}</text>
      <text x="${fmt(spec.costX)}" y="${fmt(textY)}" fill="${costFill}" font-family="${p.mono}" font-size="${spec.fontSize}"${nameWeight} text-anchor="end">~${tokPerPass}k</text>
    </g>`;
  }).join("\n    ");

  return `<!-- Column headers and legend -->
  <g font-family="${p.mono}" font-size="${spec.headerSize}" fill="${p.mist}" letter-spacing="0.6">
    <rect x="${fmt(spec.legendX)}" y="${fmt(spec.legendY - 9)}" width="10" height="10" rx="2" fill="${p.ice}"/>
    <text x="${fmt(spec.legendX + 15)}" y="${fmt(spec.legendY)}">PASSED</text>
    <rect x="${fmt(spec.legendX + 86)}" y="${fmt(spec.legendY - 9)}" width="10" height="10" rx="2" fill="${p.contradiction}" fill-opacity="0.28" stroke="${p.contradiction}" stroke-opacity="0.6" stroke-width="1"/>
    <text x="${fmt(spec.legendX + 101)}" y="${fmt(spec.legendY)}">FAILED</text>
    <text x="${fmt(spec.countX)}" y="${fmt(spec.headerY)}" text-anchor="end">PASS / FAIL</text>
    <text x="${fmt(spec.costX)}" y="${fmt(spec.headerY)}" text-anchor="end">EST. TOK / PASS</text>
  </g>
  <line x1="${fmt(spec.barX)}" y1="${fmt(spec.top - 8)}" x2="${fmt(spec.costX)}" y2="${fmt(spec.top - 8)}" stroke="${p.rail}" stroke-opacity="0.7" stroke-width="1"/>
  <!-- Rows -->
  <g>
    ${rows}
  </g>`;
}

/** Inline landing-page passed-vs-failed bar chart using theme CSS tokens. */
export function benchmarksOutcomesChartSvg(): string {
  const width = 920;
  const height = 382;
  const p = CSS_VAR_PALETTE;
  const plot = renderOutcomesPlot(
    {
      labelX: 146,
      barX: 162,
      barWidth: 500,
      top: 52,
      rowH: 31,
      barH: 16,
      countX: 760,
      costX: 886,
      headerY: 32,
      fontSize: 12,
      headerSize: 10.5,
      legendX: 162,
      legendY: 32,
    },
    p,
  );
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${xml(BENCHMARKS_OUTCOMES_ARIA_LABEL)}">
  <title>FenceBench passed versus failed runs and estimated tokens per passing run (446 valid runs)</title>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${p.panel}" stroke="${p.rail}"/>
  ${plot}
</svg>`;
}

/**
 * Standalone 1200x630 social-media SVG for passed vs. failed runs and
 * estimated tokens per passing run, with resolved brand hex colors.
 */
export function benchmarksOutcomesShareSvg(
  repoRoot = path.resolve(import.meta.dir, ".."),
): string {
  const p = STATIC_PALETTE;
  const W = BENCHMARKS_SHARE_WIDTH;
  const H = BENCHMARKS_SHARE_HEIGHT;
  const logoRaw = readFileSync(path.join(repoRoot, "assets/logo.svg"), "utf8");
  const wordmarkRaw = readFileSync(
    path.join(repoRoot, "assets/wordmark.svg"),
    "utf8",
  );
  const logo = inlineMark(logoRaw, { x: 52, y: 28, width: 38, height: 38 });
  const wordmark = inlineMark(wordmarkRaw, {
    x: 100,
    y: 33,
    width: 78,
    height: 29,
  });

  const plot = renderOutcomesPlot(
    {
      labelX: 192,
      barX: 210,
      barWidth: 664,
      top: 198,
      rowH: 36,
      barH: 18,
      countX: 996,
      costX: 1134,
      headerY: 176,
      fontSize: 13.5,
      headerSize: 11.5,
      legendX: 210,
      legendY: 176,
    },
    p,
  );

  const gridLines = [
    ...Array.from(
      { length: 21 },
      (_, i) =>
        `<line x1="0" y1="${i * 30}" x2="${W}" y2="${i * 30}" stroke="${p.rail}" stroke-opacity="0.16" stroke-width="1"/>`,
    ),
    ...Array.from(
      { length: 10 },
      (_, i) =>
        `<line x1="${(i + 1) * 120}" y1="0" x2="${(i + 1) * 120}" y2="${H}" stroke="${p.rail}" stroke-opacity="0.1" stroke-width="1"/>`,
    ),
  ].join("\n    ");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${xml(BENCHMARKS_OUTCOMES_ARIA_LABEL)}">
  <title>Kibi FenceBench Results: Passed vs. failed runs and estimated tokens per pass</title>
  <defs>
    <radialGradient id="bench-outcomes-glow" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="${p.signal}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${p.deep}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${p.deep}"/>
  <g aria-hidden="true">
    ${gridLines}
  </g>
  <rect width="${W}" height="${H}" fill="url(#bench-outcomes-glow)"/>
  <!-- Header -->
  ${logo}
  ${wordmark}
  <text x="${W - 52}" y="52" fill="${p.ice}" font-family="${p.mono}" font-size="13" letter-spacing="1.2" text-anchor="end"><tspan font-size="9.5" dy="-1.5">●</tspan><tspan dy="1.5">  BENCHMARKS · FENCEBENCH · 446 VALID RUNS</tspan></text>
  <text x="52" y="101" fill="${p.snow}" font-family="${p.sans}" font-size="30" font-weight="700" letter-spacing="-0.6">Passed vs. failed runs (and cost per passing run)</text>
  <text x="52" y="125" fill="${p.mist}" font-family="${p.sans}" font-size="14.5">Papra (9 multi-step arcs × 5 attempts) · qwen4-35b-a3b via OpenCode 2.4.4 · Kibi 2026.12.3 · est. tok/pass = median output ÷ pass rate</text>
  <!-- Chart panel -->
  <rect x="34" y="142" width="${W - 68}" height="436" rx="12" fill="${p.panel}" stroke="${p.rail}"/>
  ${plot}
  <!-- Footer -->
  <text x="52" y="606" fill="${p.ice}" font-family="${p.mono}" font-size="13">getkibi.dev/guide/benchmarks.html</text>
  <text x="${W - 52}" y="606" fill="${p.mist}" font-family="${p.sans}" font-size="12.5" text-anchor="end">In-sample arcs for Kibi · other setups ran as shipped</text>
</svg>
`;
}

/** Writes both standalone FenceBench SVGs; `bun docs-site/benchmarks-chart.ts` calls this. */
export function writeBenchmarksShareSvg(
  repoRoot = path.resolve(import.meta.dir, ".."),
): string {
  const out = path.join(repoRoot, BENCHMARKS_SVG_PATH);
  writeFileSync(out, benchmarksShareSvg(repoRoot));
  console.log(`Wrote ${BENCHMARKS_SVG_PATH}`);
  const outcomesOut = path.join(repoRoot, BENCHMARKS_OUTCOMES_SVG_PATH);
  writeFileSync(outcomesOut, benchmarksOutcomesShareSvg(repoRoot));
  console.log(`Wrote ${BENCHMARKS_OUTCOMES_SVG_PATH}`);
  return out;
}

if (import.meta.main) writeBenchmarksShareSvg();

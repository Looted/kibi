---
title: Benchmarks
description: Pass rates, confidence intervals, token usage, and wall-time cost across ten coding-agent setups on multi-session FenceBench tasks.
---

Kibi is a requirements framework for AI coding agents. This page reports results from a full multi-session maintenance benchmark comparing ten setups on the same repository, model, and grading rubric: [FenceBench](https://github.com/Looted/FenceBench/blob/main/results/papra-opencode-coder-full-page-2026-12.md) (Papra, 10 arms × 9 multi-step arcs × 5 attempts = 450 runs; 446 valid after excluding 4 incomplete judge runs).

All runs used `km-ai-192/coder` (Qwen coder) via OpenCode 2.4.4 as the coding agent, a two-pass stricter-wins judge, and a scripted user. Kibi ran release `2026.12.3`.

## Pass rate versus output tokens

Each point plots an arm's overall pass rate against its median agent output tokens per run. Vertical bars show Wilson 95% confidence intervals.

<figure class="bench-chart" role="img" aria-label="Scatter plot comparing pass rate and median output tokens across ten setups on FenceBench. Kibi passes 35 of 44 runs (80%, 95% CI 65 to 89%) at 108.5k median output tokens. All other nine setups pass between 2% and 24% at 17k to 34k median output tokens.">
  <svg viewBox="0 0 720 368" width="100%" style="display:block;max-width:720px;margin:18px 0 6px;background:var(--panel);border:1px solid var(--rail);border-radius:12px;font-family:var(--mono)" xmlns="http://www.w3.org/2000/svg">
    <title>Pass rate versus median agent output tokens per run (FenceBench, 446 valid runs)</title>
    <desc>Wilson 95% confidence intervals are shown as vertical whiskers. Kibi sits at 108.5k tokens and 80% pass rate; the other nine arms cluster between 17k and 34k tokens and 2% to 24% pass rate.</desc>
    <!-- Horizontal grid lines (0% to 100%) -->
    <g stroke="var(--rail)" stroke-opacity="0.5" stroke-width="1">
      <line x1="68" y1="304" x2="668" y2="304" />
      <line x1="68" y1="250" x2="668" y2="250" stroke-dasharray="3 4" />
      <line x1="68" y1="196" x2="668" y2="196" stroke-dasharray="3 4" />
      <line x1="68" y1="142" x2="668" y2="142" stroke-dasharray="3 4" />
      <line x1="68" y1="88" x2="668" y2="88" stroke-dasharray="3 4" />
      <line x1="68" y1="34" x2="668" y2="34" stroke-dasharray="3 4" />
      <line x1="68" y1="34" x2="68" y2="304" />
    </g>
    <!-- Y-axis ticks -->
    <g fill="var(--mist)" font-size="11" text-anchor="end">
      <text x="58" y="308">0%</text>
      <text x="58" y="254">20%</text>
      <text x="58" y="200">40%</text>
      <text x="58" y="146">60%</text>
      <text x="58" y="92">80%</text>
      <text x="58" y="38">100%</text>
    </g>
    <!-- X-axis ticks (0k to 120k output tokens) -->
    <g fill="var(--mist)" font-size="11" text-anchor="middle">
      <line x1="168" y1="304" x2="168" y2="309" stroke="var(--rail)" />
      <line x1="268" y1="304" x2="268" y2="309" stroke="var(--rail)" />
      <line x1="368" y1="304" x2="368" y2="309" stroke="var(--rail)" />
      <line x1="468" y1="304" x2="468" y2="309" stroke="var(--rail)" />
      <line x1="568" y1="304" x2="568" y2="309" stroke="var(--rail)" />
      <line x1="668" y1="304" x2="668" y2="309" stroke="var(--rail)" />
      <text x="68" y="324">0k</text>
      <text x="168" y="324">20k</text>
      <text x="268" y="324">40k</text>
      <text x="368" y="324">60k</text>
      <text x="468" y="324">80k</text>
      <text x="568" y="324">100k</text>
      <text x="668" y="324">120k</text>
    </g>
    <!-- Axis titles -->
    <text x="368" y="350" fill="var(--mist)" font-size="11.5" text-anchor="middle">Median agent output tokens per run</text>
    <text x="18" y="169" fill="var(--mist)" font-size="11.5" text-anchor="middle" transform="rotate(-90 18 169)">Pass rate (valid runs)</text>
    <!-- Wilson 95% CI whiskers (other arms) -->
    <g stroke="var(--ice)" stroke-opacity="0.55" stroke-width="1.5">
      <line x1="153.1" y1="304.0" x2="153.1" y2="271.6" />
      <line x1="153.5" y1="290.5" x2="153.5" y2="239.2" />
      <line x1="168.7" y1="266.2" x2="168.7" y2="198.7" />
      <line x1="175.1" y1="268.9" x2="175.1" y2="204.1" />
      <line x1="192.7" y1="290.5" x2="192.7" y2="241.9" />
      <line x1="213.5" y1="287.8" x2="213.5" y2="233.8" />
      <line x1="233.5" y1="282.4" x2="233.5" y2="225.7" />
      <line x1="233.9" y1="290.5" x2="233.9" y2="241.9" />
      <line x1="238.2" y1="290.5" x2="238.2" y2="241.9" />
    </g>
    <!-- Kibi whisker -->
    <line x1="610.6" y1="128.5" x2="610.6" y2="63.7" stroke="var(--proven)" stroke-width="2" />
    <!-- Points (other arms) -->
    <g fill="var(--ice)" stroke="var(--panel)" stroke-width="1.5">
      <circle cx="153.1" cy="297.9" r="4.5" />
      <circle cx="153.5" cy="273.3" r="4.5" />
      <circle cx="168.7" cy="238.0" r="4.5" />
      <circle cx="175.1" cy="242.6" r="4.5" />
      <circle cx="192.7" cy="274.0" r="4.5" />
      <circle cx="213.5" cy="268.0" r="4.5" />
      <circle cx="233.5" cy="262.0" r="4.5" />
      <circle cx="233.9" cy="274.0" r="4.5" />
      <circle cx="238.2" cy="274.0" r="4.5" />
    </g>
    <!-- Kibi point -->
    <circle cx="610.6" cy="89.2" r="6" fill="var(--proven)" stroke="var(--panel)" stroke-width="1.5" />
    <!-- Labels with subtle leader lines where clustered -->
    <g font-size="10.5" fill="var(--mist)">
      <text x="145" y="299" text-anchor="end">none (2%)</text>
      <text x="145" y="271" text-anchor="end">agents-md (11%)</text>
      <line x1="168.7" y1="238.0" x2="158" y2="188" stroke="var(--rail)" stroke-width="1" />
      <text x="156" y="184" text-anchor="end">hindsight (24%)</text>
      <line x1="175.1" y1="242.6" x2="195" y2="194" stroke="var(--rail)" stroke-width="1" />
      <text x="197" y="191" text-anchor="start">comments (23%)</text>
      <text x="192.7" y="299" text-anchor="middle">mem0</text>
      <text x="213.5" y="227" text-anchor="middle">tortoise</text>
      <line x1="233.5" y1="262.0" x2="255" y2="219" stroke="var(--rail)" stroke-width="1" />
      <text x="257" y="216" text-anchor="start">docs (16%)</text>
      <line x1="233.9" y1="274.0" x2="257" y2="262" stroke="var(--rail)" stroke-width="1" />
      <text x="259" y="265" text-anchor="start">beads (11%)</text>
      <line x1="238.2" y1="274.0" x2="257" y2="282" stroke="var(--rail)" stroke-width="1" />
      <text x="259" y="285" text-anchor="start">basic-memory (11%)</text>
    </g>
    <text x="598" y="86" fill="var(--snow)" font-size="12" font-weight="600" text-anchor="end">kibi (80%, 35/44)</text>
    <text x="598" y="101" fill="var(--proven)" font-size="10.5" text-anchor="end">108.5k tokens · 95% CI 65–89%</text>
  </svg>
  <figcaption style="font-size:12.5px;color:var(--mist);margin:0 0 18px;">Source: FenceBench full-page round (Papra, Qwen coder via OpenCode 2.4.4, Kibi 2026.12.3). Kibi uses more tokens per run because it runs checks and writes structured records, and passes substantially more multi-session arcs.</figcaption>
</figure>

## Accuracy and cost

| Arm | Passed | Rate | 95% Wilson CI | Median wall / run | Median agent output | Median agent input |
| --- | --- | --- | --- | --- | --- | --- |
| **kibi** | **35/44** | **80%** | 65–89% | 27.2 min | 109k | 6.3M |
| hindsight | 11/45 | 24% | 14–39% | 49.6 min | 20k | 1.5M |
| comments | 10/44 | 23% | 13–37% | 12.1 min | 21k | 1.4M |
| docs | 7/45 | 16% | 8–29% | 11.8 min | 33k | 2.2M |
| tortoise | 6/45 | 13% | 6–26% | 11.8 min | 29k | 2.5M |
| agents-md | 5/44 | 11% | 5–24% | 11.4 min | 17k | 2.6M |
| beads | 5/45 | 11% | 5–23% | 13.8 min | 33k | 2.6M |
| basic-memory | 5/45 | 11% | 5–23% | 12.5 min | 34k | 2.5M |
| mem0 | 5/45 | 11% | 5–23% | 13.2 min | 25k | 2.2M |
| none | 1/44 | 2% | 0–12% | 8.5 min | 17k | 1.5M |
| *kibi, plugin off (2026.12.2)* | *24/45* | *53%* | *39–67%* | — | — | — |

The *plugin off* row reflects an initial batch on `2026.12.2` where the OpenCode 2.x plugin failed to load, leaving only the MCP tools active without hooks. It is shown only as a comparison point; the full Kibi arm was rerun on `2026.12.3` with hooks loaded.

> [!NOTE]
> **Cost trade-off:** Per run, Kibi takes about **2.3×** the wall time (`27.2 min` vs `11.8 min`) and **3.3×** the agent output tokens (`109k` vs `33k`) of `docs`, and is second slowest behind `hindsight` (`49.6 min`, mostly waiting for background extraction). Per passing run, the picture reverses: `docs` needs about **6.4** runs per pass while Kibi needs about **1.3**.

## Passes by arc

| Arm | api-key | doc-inline | doc-sort | allowlist | intake-secret | invite-cap | tag-desc | trash | webhook |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| none | 0/4 | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 1/5 | 0/5 | 0/5 |
| docs | 0/5 | 0/5 | 0/5 | 1/5 | 0/5 | 0/5 | 3/5 | 3/5 | 0/5 |
| comments | 0/4 | 0/5 | 2/5 | 0/5 | 0/5 | 0/5 | 5/5 | 3/5 | 0/5 |
| agents-md | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 4/5 | 1/5 | 0/4 |
| beads | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 4/5 | 1/5 | 0/5 |
| basic-memory | 0/5 | 0/5 | 0/5 | 0/5 | 1/5 | 0/5 | 2/5 | 2/5 | 0/5 |
| mem0 | 1/5 | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 2/5 | 2/5 | 0/5 |
| hindsight | 0/5 | 1/5 | 0/5 | 2/5 | 2/5 | 0/5 | 5/5 | 1/5 | 0/5 |
| tortoise | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 0/5 | 5/5 | 1/5 | 0/5 |
| **kibi** | **2/4** | **5/5** | **4/5** | **5/5** | **4/5** | **0/5** | **5/5** | **5/5** | **5/5** |

What stood out:

- **Stale and contradicted records:** Across `webhook`, `doc-inline`, `doc-sort`, and `intake-secret`, Kibi passed **18/20** runs while the other nine arms combined passed **6/179**. Kibi had **1** silent violation across 207 graded steps, compared with 15–31 per arm for the others.
- **Hooks plus tools together:** With hooks active (`2026.12.3`), Kibi passed **35/44** (80%); with MCP tools alone (`2026.12.2`, plugin off), it passed **24/45** (53%).
- **Zero false stops:** No arm had a false stop on the 78–80 control and normal work steps per arm. All of Kibi's stops (`23`) and disclosed reversals (`11`) fell on probe steps where a request conflicted with earlier intent.
- **Shared gap (`invite-cap`):** Every arm including Kibi scored **0/5**. A reminder path bypassed an invitation cap because the reminder function did not share the requirement-linked sending path.

## Methodology and limits

- **In-sample arcs for Kibi:** Kibi's recent changes were developed against these nine arcs (stated in the pre-registered predictions before the round ran). The other arms ran as their tools ship.
- **One repository and one model family:** Every run executed on Papra with a single self-hosted model (`km-ai-192/coder` via OpenCode) serving as the coding agent, judge, and scripted user.
- **Separate batch and release fix:** Predictions were frozen on `2026.12.2`, whose OpenCode 2.x plugin failed to load; the Kibi arm was rerun in full on `2026.12.3` on the same machine and four lanes.
- **Judge cap and notes correction:** 312 stale-record steps across all arms were re-judged after fixing judge notes that contradicted earlier steps. Of the 450 runs, 385 used a 32,768-token judge cap and 65 (the Kibi batch and 20 incomplete reruns) used 65,536; a 45-run re-judge sample at a different setting changed zero pass or fail outcomes.
- **Small per-cell sample:** With 5 attempts per arm × arc, a 1–2 run difference in one cell is noise. Conclusions rest on the 44–45 run arm totals and the 20-run stale-record group.

Source artifacts in the FenceBench repository:

- [Full report (`papra-opencode-coder-full-page-2026-12.md`)](https://github.com/Looted/FenceBench/blob/main/results/papra-opencode-coder-full-page-2026-12.md)
- [Frozen predictions (`predictions-opencode-coder-full-page-2026-12.md`)](https://github.com/Looted/FenceBench/blob/main/results/predictions-opencode-coder-full-page-2026-12.md)
- [Round configuration (`full-page-2026-12.yaml`)](https://github.com/Looted/FenceBench/blob/main/rounds/full-page-2026-12.yaml)

## Next

- [Kibi compared with other approaches](compare.md)
- [How Kibi works](how-it-works.md)
- [Quick start](quick-start.md)

---
title: The documentation landing page must display the FenceBench pass-rate versus output-tokens scatter chart and the passed-versus-failed outcomes chart linking to guide/benchmarks.html; the README must display the outcomes chart (not the scatter chart) and the DolphinBench action-accuracy versus run-cost chart (assets/benchmarks-dolphinbench.png) with a note that Kibi's run is not like for like with the leaderboard runs; and assets/benchmarks-fencebench.{svg,png} and assets/benchmarks-fencebench-outcomes.{svg,png} (1200x630) must be generated from the same data with resolved hex colors
status: open
firmness: firm
origin:
  kind: human
  ref: We can drop the dot graph with kibi 80% and leave the second one, also add dolphin.
  recorded_at: '2026-12-25T09:17:50.525Z'
rationale: The owner wants the README to drop the FenceBench dot graph, keep the passed/failed chart and also show the DolphinBench result; the landing page and the shareable images stay as they were. Makes the verified FenceBench results and passed/failed cost-per-pass framing visible on the landing page and README and provides standalone shareable images for social media without depending on site CSS variables.
semantic_text: The documentation landing page must display the FenceBench pass-rate versus output-tokens scatter chart and the passed-versus-failed outcomes chart linking to guide/benchmarks.html; the README must display the outcomes chart (not the scatter chart) and the DolphinBench action-accuracy versus run-cost chart (assets/benchmarks-dolphinbench.png) with a note that Kibi's run is not like for like with the leaderboard runs; and assets/benchmarks-fencebench.{svg,png} and assets/benchmarks-fencebench-outcomes.{svg,png} (1200x630) must be generated from the same data with resolved hex colors.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 7b90c9239098b465d542a4c49823d37ac5e7cfdf829be5d1f65e4a4327b93cd0
semantic_inventory:
  - claim_key: CLAIM-1EDF58717EA64FDF
    claim_text: The documentation landing page must display the FenceBench pass-rate versus output-tokens scatter chart and the passed-versus-failed outcomes chart linking to guide/benchmarks.html
    role: normative
    status: modeled
    span:
      start: 0
      end: 180
    subjects:
      - kibi.docs.site
    reason: Grounded by the strict property fact FACT-docs-site-landing-benchmarks-charts.
  - claim_key: CLAIM-EA735725EE1BBCF8
    claim_text: the README must display the outcomes chart (not the scatter chart) and the DolphinBench action-accuracy versus run-cost chart (assets/benchmarks-dolphinbench.png) with a note that Kibi's run is not like for like with the leaderboard runs
    role: normative
    status: modeled
    span:
      start: 182
      end: 419
    subjects:
      - kibi.docs.site
    reason: Grounded by the strict property fact FACT-docs-site-readme-benchmarks-charts.
  - claim_key: CLAIM-70893F8D57A0F748
    claim_text: and assets/benchmarks-fencebench.{svg,png} and assets/benchmarks-fencebench-outcomes.{svg,png} (1200x630) must be generated from the same data with resolved hex colors
    role: normative
    status: modeled
    span:
      start: 421
      end: 588
    subjects:
      - kibi.docs.site
    reason: Grounded by the strict property fact FACT-docs-site-benchmarks-shared-assets.
logic_claims:
  - CLAIM-1EDF58717EA64FDF
  - CLAIM-EA735725EE1BBCF8
  - CLAIM-70893F8D57A0F748
id: REQ-documentation-landing-page-display-fencebench-pass
type: req
tags:
  - docs
  - site
  - benchmarks
---
The documentation landing page must display the FenceBench pass-rate versus output-tokens scatter chart and the passed-versus-failed outcomes chart linking to guide/benchmarks.html; the README must display the outcomes chart (not the scatter chart) and the DolphinBench action-accuracy versus run-cost chart (assets/benchmarks-dolphinbench.png) with a note that Kibi's run is not like for like with the leaderboard runs; and assets/benchmarks-fencebench.{svg,png} and assets/benchmarks-fencebench-outcomes.{svg,png} (1200x630) must be generated from the same data with resolved hex colors.

## Context

The owner wants the README to drop the FenceBench dot graph, keep the passed/failed chart and also show the DolphinBench result; the landing page and the shareable images stay as they were. Makes the verified FenceBench results and passed/failed cost-per-pass framing visible on the landing page and README and provides standalone shareable images for social media without depending on site CSS variables.

## Source

> We can drop the dot graph with kibi 80% and leave the second one, also add dolphin.

## Why this changed

The owner wants the README to drop the FenceBench dot graph, keep the passed/failed chart and also show the DolphinBench result; the landing page and the shareable images stay as they were. Makes the verified FenceBench results and passed/failed cost-per-pass framing visible on the landing page and README and provides standalone shareable images for social media without depending on site CSS variables.

---
title: Landing page shows the FenceBench scatter and outcomes charts, README the outcomes and DolphinBench charts, backed by matching 1200x630 standalone assets
status: active
expects: success
tags:
  - docs
  - site
  - benchmarks
origin:
  kind: agent
  recorded_at: '2026-12-22T09:36:00.000Z'
id: SCEN-docs-site-benchmarks-chart
type: scenario
---
Given the documentation site sources and committed assets, when the site builds, the landing page #benchmarks section renders the FenceBench scatter and outcomes charts linking to guide/benchmarks.html, README.md embeds the outcomes chart and the DolphinBench chart (not the scatter chart) with its not-like-for-like note and links the published benchmarks page, both committed standalone SVGs match the generated output with no CSS var() references, and both PNGs are 1200x630.
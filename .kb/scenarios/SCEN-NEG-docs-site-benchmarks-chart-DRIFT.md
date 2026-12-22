---
title: Benchmarks verification rejects drifted standalone SVGs, unresolved CSS variables, or non-1200x630 PNGs
status: active
expects: rejection
tags:
  - negative-path
  - docs
  - site
  - benchmarks
origin:
  kind: agent
  recorded_at: '2026-12-22T09:36:00.000Z'
id: SCEN-NEG-docs-site-benchmarks-chart-DRIFT
type: scenario
---
Given the repository assets, when either committed FenceBench SVG differs from the generated output, contains unresolved var() references, or either committed PNG is not 1200x630, the docs-site pages verification test rejects the mismatch so standalone social assets cannot silently drift from the landing page.
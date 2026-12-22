---
title: Offline @getkibi/plugin-onboarding verifies assets, matches Python KLOM v1 parity, and harvests doc spans, symbol roles, and cross-modal matches
status: active
expects: success
tags:
  - plugins
  - onboarding
  - offline
origin:
  kind: agent
  recorded_at: '2026-12-22T11:01:58.657Z'
id: SCEN-plugin-onboarding-offline-parity
type: scenario
---
Verifies the positive offline runtime contract for @getkibi/plugin-onboarding: SHA-256 asset integrity verification, Python-to-TypeScript KLOM v1 float parity (< 1e-6), WordPiece tokenization, SI quantity normalization, 16-dim structural features, and multi-head harvesting.
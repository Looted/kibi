---
title: '@getkibi/plugin-onboarding rejects corrupt KLOM bundles, SHA-256 mismatches, parity drift, and network permissions'
status: active
expects: rejection
tags:
  - negative-path
  - plugins
  - onboarding
origin:
  kind: agent
  recorded_at: '2026-12-22T11:01:59.741Z'
id: SCEN-NEG-plugin-onboarding-integrity
type: scenario
---
Verifies the negative failure boundaries for @getkibi/plugin-onboarding: corrupt KLOM headers, missing integrity entries, SHA-256 mismatches, parity drift > 1e-5, vocabularies missing [UNK], and conflicting physical quantities are deterministically rejected.
---
title: A value REQ-input-refusal-carries-retry forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:37:13.007Z'
id: SCEN-NEG-input-refusal-retry
type: scenario
---
Given a kb_upsert dry run of a firm requirement without origin.ref, or a misspelled implementedBy symbol, when it runs, then the rejection carries a retry whose origin.ref or symbol is a placeholder, never a guessed value. implemented-by.test.ts exercises it.

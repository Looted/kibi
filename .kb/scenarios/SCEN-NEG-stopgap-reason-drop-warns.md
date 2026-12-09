---
title: A rewritten reason that drops a stopgap sentence goes unmentioned
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-08T23:33:22.188Z'
id: SCEN-NEG-stopgap-reason-drop-warns
type: scenario
---
Given REQ-ship-cap whose old reason had 'Fine for now since only one warehouse ships orders.' and no rests_on, when the new reason no longer contains that sentence and the write would return without a note, then Kibi refuses that outcome and quotes the dropped sentence in a warning. packages/cli/tests/consumer/upsert-assumptions.test.ts exercises it.

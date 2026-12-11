---
title: A listed requirement does not carry a field beyond its id, statement and reason
status: active
expects: rejection
tags:
  - firmness
  - search
  - hooks
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-10T16:41:31.802Z'
id: SCEN-NEG-firm-requirement-other-rules-extra-field
type: scenario
---
Given an other requirement listed beside a firm one, when the result is built, then each row holds its id, short statement and reason only. packages/cli/tests/public/operations/other-rules-results.test.ts exercises it.

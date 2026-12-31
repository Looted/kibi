---
title: A reversed relationship is rewritten in a form that drops a sent field
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T16:58:18.505Z'
id: SCEN-NEG-refusal-retry-reversed-relationship
type: scenario
---
Given a refused reversed relationship beside a sent field that plannedFacts does not carry, when the retry is built, then it does not use plannedFacts.
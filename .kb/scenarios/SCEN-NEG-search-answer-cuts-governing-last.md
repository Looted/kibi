---
title: A kb_search answer that cuts a governing requirement while evidence remains is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:08.257Z'
id: SCEN-NEG-search-answer-cuts-governing-last
type: scenario
---
Given an answer over its size budget that still holds look-alike rows or a governing requirement's tests, when it is fitted, then no governing requirement's statement, reason or place is cut before they are gone; the answer is not marked truncated for evidence it dropped. packages/cli/tests/search-answer.test.ts exercises it.
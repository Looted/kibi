---
title: Keeps is refused, and the checks block, while a contradiction is open
status: active
expects: rejection
tags:
  - negative-path
  - firmness
origin:
  kind: agent
  recorded_at: '2026-12-02T19:52:42.797Z'
id: SCEN-NEG-firm-requirement-contradicted-KEEPS
type: scenario
---
Given a firm requirement with an open recorded contradiction, when an agent sends kb_review_firm_edit with verdict keeps for it (alone or in the same call as contradicted), then the whole call is refused and nothing is written, and the refusal names the recorded note and says to ask the person which holds; a contradicted verdict without the current statement version, or a holds verdict without requestQuote or with no open contradiction, is refused the same way. kibi check --staged reports firm_requirement_contradicted and kb_check reports firm-requirement-contradicted as blocking for as long as it stays open. packages/cli/tests/public-mutation/operations/firm-edit-review.mutation.test.ts, packages/cli/tests/public-mutation/impact/firm-edit-gate.mutation.test.ts and packages/cli/tests/public/operations/code-contradictions.test.ts exercise it.
---
title: A result with no other requirement on the code path, or no firm requirement, lists none
status: active
expects: rejection
tags:
  - firmness
  - search
  - hooks
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-10T16:27:57.563Z'
id: SCEN-NEG-firm-requirement-other-rules-none
type: scenario
---
Given a firm requirement alone on its code path, a first search result that is not firm, a retired requirement of the same file or the firm requirement itself, when kb_query, kb_search or kb_review_firm_edit return their result, then it carries no other-requirements section and no question to ask. packages/cli/tests/public/operations/other-rules-results.test.ts exercises it.

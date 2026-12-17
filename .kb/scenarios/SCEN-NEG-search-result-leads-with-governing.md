---
title: A kb_search result that puts the answer layer after the cards, or flags dropped evidence as truncated, is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:11.816Z'
id: SCEN-NEG-search-result-leads-with-governing
type: scenario
---
Given a kb_search result whose answer layer follows the ranked cards, or an answer marked truncated only because linked facts or look-alike rows were dropped, when the result is checked, then it is refused: the answer comes first and dropped evidence is counted in droppedEvidence. packages/cli/tests/public-mutation/operations/discovery-search.mutation.test.ts and search-answer.test.ts exercise it.
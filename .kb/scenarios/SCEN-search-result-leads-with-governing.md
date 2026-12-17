---
title: A kb_search result opens with the answer layer and its top governing reason
status: active
expects: success
tags:
  - search
  - answer
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:10.093Z'
id: SCEN-search-result-leads-with-governing
type: scenario
---
Given a kb_search over a KB where five requirements govern the question beside many look-alikes, when the CLI prints the result as JSON, then the first key of its data is answer, the first key of the answer is governing, each requirement opens with its id, title, statement and why, and the top requirement's reason, with its cut marker, ends within the first 3,000 characters; the result's own truncated flag still says more ranked rows exist. packages/cli/tests/consumer/search-leads-with-governing.test.ts, search-answer.test.ts, discovery-search.mutation.test.ts and result-budget.test.ts exercise it.
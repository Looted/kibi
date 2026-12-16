---
title: A squeezed kb_search answer keeps every governing statement and reason while look-alike rows go
status: active
expects: success
tags:
  - search
  - answer
priority: must
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:05.885Z'
id: SCEN-search-answer-cuts-governing-last
type: scenario
---
Given a kb_search answer with five governing requirements, each with a reason of up to 1,200 characters, and look-alike rows, observations, ADR excerpts, tests, scenarios and facts that together exceed the answer's size budget, when the answer is fitted, then the look-alike and superseded rows go first, then the observations, the ADR excerpts, and each governing requirement's tests, scenarios, exceptions and extra facts, and every governing requirement keeps its id, title, statement and reason; a reason longer than 1,200 characters ends in a marker naming the kb_query call that shows it whole. packages/cli/tests/search-answer.test.ts and search-answer-mutation.test.ts exercise it.
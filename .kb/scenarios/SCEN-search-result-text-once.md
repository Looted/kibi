---
title: 'REQ-kb-search-result-text-once: happy path'
status: active
expects: success
priority: must
tags:
  - search
  - cost
origin:
  kind: agent
  recorded_at: '2026-12-13T19:38:24.201Z'
id: SCEN-search-result-text-once
type: scenario
---
Given a kb_search whose card row line reads "REQ-x [firm]: Title — statement" and whose governing requirement statement opens with its title, when the search runs without fields full, then the row gives id and type with the line, the governing entry has no title, and each next action appears once. discovery-search.mutation.test.ts, search-answer-mutation.test.ts and result-envelope.mutation.test.ts exercise it.

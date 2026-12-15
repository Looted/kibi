---
title: Search and query show the reasons of what a requirement replaced
status: active
expects: success
priority: must
tags:
  - reason
  - search
origin:
  kind: agent
  recorded_at: '2026-12-15T16:34:27.776Z'
id: SCEN-search-shows-earlier-reasons
type: scenario
---
Given a current requirement that supersedes another, when kb_search or kb_query shows it, then the result also shows the reasons of the earlier record, or says reason not recorded for one without a reason. packages/cli/tests/search-answer.test.ts and discovery-query-earlier-reasons.test.ts exercise it.

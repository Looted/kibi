---
expects: success
status: active
tags:
  - search
  - answer
  - progressive-disclosure
title: Summary kb_search omits redundant fields while preserving cards and warnings
origin:
  kind: agent
  recorded_at: '2026-12-05T11:53:30.782Z'
id: SCEN-without-fields-set-full-kb-search
type: scenario
---
When `kb_search` runs without `fields: "full"`, the summary answer omits empty lists, default-valued fields, fact `title` when `claim` is present, static `answer.note` boilerplate, redundant fused hints, and trailing MCP text summaries while keeping all five ranked cards and situational warnings. With `fields: "full"`, the full uncompacted payload is returned.
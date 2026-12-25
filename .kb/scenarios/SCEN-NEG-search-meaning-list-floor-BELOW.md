---
title: A meaning list naming a decision scored below 0.27 is refused
status: active
priority: should
expects: rejection
tags:
  - negative-path
  - search
origin:
  kind: agent
  recorded_at: '2026-12-25T10:08:21.760Z'
id: SCEN-NEG-search-meaning-list-floor-BELOW
type: scenario
---
Given a provider that scores a decision 0.2699, above the fusion floor of 0.22, when the meaning list names it, then it is refused: a listed decision has a credited score of at least 0.27.
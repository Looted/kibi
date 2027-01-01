---
title: A kb_search answer changed by diagnostic mode is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T12:51:14.374Z'
id: SCEN-NEG-diagnostic-search-rows-answer-changed
type: scenario
---
Given the same knowledge base, when kb_search runs with diagnostic mode on and off, then an answer that differs between the two is rejected.
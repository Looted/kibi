---
expects: rejection
status: active
tags:
  - search
  - answer
  - progressive-disclosure
title: Summary kb_search returning more than 5 ranked cards is rejected
origin:
  kind: agent
  recorded_at: '2026-12-05T12:02:38.116Z'
id: SCEN-NEG-without-fields-set-full-kb-search-gt
type: scenario
---
A summary kb_search that returns more than five ranked cards would undo the payload compaction from issue #891, because extra cards are the largest block agents pay for on every search, so the default stays at five.
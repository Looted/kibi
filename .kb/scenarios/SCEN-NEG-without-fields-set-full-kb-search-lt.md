---
expects: rejection
status: active
tags:
  - search
  - answer
  - progressive-disclosure
title: Summary kb_search returning fewer than 5 ranked cards is rejected
origin:
  kind: agent
  recorded_at: '2026-12-05T12:02:42.272Z'
id: SCEN-NEG-without-fields-set-full-kb-search-lt
type: scenario
---
A summary kb_search that returns fewer than five ranked cards when five exist would hide the governing decision for roughly six in a hundred questions, since the retrieval replay measured recall at three cards at 79% against 85% at five.
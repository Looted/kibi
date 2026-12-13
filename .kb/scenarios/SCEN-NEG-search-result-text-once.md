---
title: A value REQ-kb-search-result-text-once forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-13T19:38:25.644Z'
id: SCEN-NEG-search-result-text-once
type: scenario
---
Given a card row whose line is clipped or whose title holds " — ", when the search runs, then the row keeps its title, because the line does not spell it out. discovery-search.mutation.test.ts exercises it.

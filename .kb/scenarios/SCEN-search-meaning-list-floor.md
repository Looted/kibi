---
title: A decision scoring 0.27 or more can be listed as related by meaning
status: active
priority: should
expects: success
tags:
  - search
origin:
  kind: agent
  recorded_at: '2026-12-25T10:08:19.946Z'
id: SCEN-search-meaning-list-floor
type: scenario
---
Given a provider that scores a decision 0.27 or more and a closer decision that takes the only card, when kb_search answers, then the meaning list can name that decision (within the cap of 7).
---
title: Null questions pair a title only with requirements of other areas
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T17:21:28.274Z'
id: SCEN-search-confidence-null-questions-other-areas
type: scenario
expects: success
---
Given current requirements of several areas, when the null questions are built, then each sampled requirement's title is asked only against requirements of other areas, with the key segments nearly all keys share left out of the area.
---
title: kibi migrate retitles a firm rule and the commit gate takes it
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T00:47:33.494Z'
id: SCEN-kibi-accept-own-retitle-firm-rule
type: scenario
---
Given a committed firm requirement whose title was cut with an ellipsis, when the person runs kibi migrate and stages the result, then kibi check --staged and decision-firm-edited accept the derived title without new human words, while a title written by hand on the same rule is refused.

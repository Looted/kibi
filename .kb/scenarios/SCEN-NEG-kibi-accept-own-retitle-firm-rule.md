---
title: Kibi's own retitle of a firm rule is never held for approval
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T00:49:12.947Z'
id: SCEN-NEG-kibi-accept-own-retitle-firm-rule
type: scenario
---
Given a committed firm requirement whose title was cut with an ellipsis, when kibi migrate derives the title from the unchanged statement and the commit gate is asked to approve it first, then no approval is asked and the gate does not refuse it; only a title written by hand is refused.

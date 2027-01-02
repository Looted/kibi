---
title: A hand-written firm title is refused
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:12:17.117Z'
id: SCEN-kibi-check-staged-refuse-commit-changes
type: scenario
---
Given a committed firm requirement, when its title is rewritten by hand and staged, then kibi check --staged reports that the title changed without new human words.

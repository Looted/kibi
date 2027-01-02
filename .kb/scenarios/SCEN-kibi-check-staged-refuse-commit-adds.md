---
title: A commit with a newly cut title is refused
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:10:59.304Z'
id: SCEN-kibi-check-staged-refuse-commit-adds
type: scenario
---
Given a committed requirement, when a commit retitles it with an ellipsis, then kibi check --staged says the title is cut off.

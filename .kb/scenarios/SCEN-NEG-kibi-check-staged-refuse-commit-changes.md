---
title: A firm rule is not retitled by hand without new words
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:12:21.616Z'
id: SCEN-NEG-kibi-check-staged-refuse-commit-changes
type: scenario
---
Given a firm requirement retitled by hand with no new human words, when the person commits, then the commit does not pass kibi check --staged.

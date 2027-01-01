---
title: A cut title is not committed
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:11:03.928Z'
id: SCEN-NEG-kibi-check-staged-refuse-commit-adds
type: scenario
---
Given a requirement retitled with an ellipsis and staged, when the person commits, then the commit does not pass kibi check --staged.

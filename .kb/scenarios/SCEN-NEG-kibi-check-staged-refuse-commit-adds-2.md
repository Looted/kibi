---
title: A key-shaped fact title is not committed
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:11:43.196Z'
id: SCEN-NEG-kibi-check-staged-refuse-commit-adds-2
type: scenario
---
Given a staged new fact titled with a key and a value, when the person commits, then the commit does not pass kibi check --staged.

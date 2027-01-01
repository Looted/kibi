---
title: Two runs writing to one diagnostic log file is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:37.498Z'
id: SCEN-NEG-diagnostic-run-logs-shared-file
type: scenario
---
Given two machine sessions sharing one folder, when each searches, then each writes its own file; a file shared by two runs is rejected.

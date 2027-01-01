---
title: A diagnostic file that no run wrote rows to is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T12:50:58.394Z'
id: SCEN-NEG-diagnostic-run-logs-file-without-run
type: scenario
---
Given diagnostic mode on and KIBI_DIAGNOSTIC_DIR set, when one checkout writes rows, then every file in that folder holds that run's rows; a file that holds no run's rows is rejected.
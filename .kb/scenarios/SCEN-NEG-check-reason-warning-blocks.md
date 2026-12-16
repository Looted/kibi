---
title: The missing-reason warning never refuses the commit
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T17:00:32.766Z'
id: SCEN-NEG-check-reason-warning-blocks
type: scenario
---
Given a firm requirement with no recorded reason, when its missing-reason warning would refuse the commit or change the exit code of the check, then Kibi refuses that outcome: the finding is a warning with blocking false, whatever the number of requirements it names.

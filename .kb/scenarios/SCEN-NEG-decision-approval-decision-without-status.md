---
title: Refused when the signoff view lists a guarded change without saying whether it is approved
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-decision-approval-commit-gate
origin:
  kind: agent
  recorded_at: '2026-12-18T18:31:02.684Z'
id: SCEN-NEG-decision-approval-decision-without-status
type: scenario
---
Given a project where the signoff view lists a guarded change without saying whether it is approved, which REQ-decision-approval-commit-gate forbids, then Kibi rejects that outcome, and TEST-decision-approval-commit-gate fails if the code allows it.
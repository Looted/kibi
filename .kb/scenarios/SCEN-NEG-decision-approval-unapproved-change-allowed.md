---
title: Refused when a staged level change or lowered floor with no approval record is let into a commit
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-decision-approval-commit-gate
origin:
  kind: agent
  recorded_at: '2026-12-18T18:30:50.219Z'
id: SCEN-NEG-decision-approval-unapproved-change-allowed
type: scenario
---
Given a project where a staged level change or lowered floor with no approval record is let into a commit, which REQ-decision-approval-commit-gate forbids, then Kibi rejects that outcome, and TEST-decision-approval-commit-gate fails if the code allows it.
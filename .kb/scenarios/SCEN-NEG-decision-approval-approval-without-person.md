---
title: Refused when an approval is recorded without the person's name or words
status: active
expects: rejection
tags:
  - negative-path
  - levels
text_ref: REQ-decision-approval-commit-gate
origin:
  kind: agent
  recorded_at: '2026-12-18T18:30:56.468Z'
id: SCEN-NEG-decision-approval-approval-without-person
type: scenario
---
Given a project where an approval is recorded without the person's name or words, which REQ-decision-approval-commit-gate forbids, then Kibi rejects that outcome, and TEST-decision-approval-commit-gate fails if the code allows it.
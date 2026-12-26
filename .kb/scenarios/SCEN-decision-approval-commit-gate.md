---
title: A level change waits for the person's approval, then the commit goes through
status: active
expects: success
tags:
  - levels
  - signoff
origin:
  kind: agent
  recorded_at: '2026-12-18T18:31:03.972Z'
id: SCEN-decision-approval-commit-gate
type: scenario
---
Given a staged change of kibi.level from test to remember and no open assumption naming that change, when the agent runs kibi check --staged, then it reports decision_unapproved and blocks the commit, and kibi signoff lists the change as waiting for the person's answer. When the person answers and the approval is recorded with kibi signoff --approve with their name and their words, and staged with the change, then kibi check --staged lets the commit through and kibi signoff shows the change as approved by that person with their words. Lowering a requirement's required_evidence works the same way, and an approval with no name or no words is refused.
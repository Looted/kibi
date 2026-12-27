---
title: A conflict report that leaves out the commit behind the code is wrong
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-25T19:07:42.980Z'
id: SCEN-NEG-conflict-report-without-code-commit
type: scenario
---
Given a firm requirement recorded after its code, when a review result, kibi check finding, search doubt or signoff question reports the conflict without the commit behind the code and its subject, then the assertions in packages/cli/tests/consumer/code-predates-record.test.ts fail.
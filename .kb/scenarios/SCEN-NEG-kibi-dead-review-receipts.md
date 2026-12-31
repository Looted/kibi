---
title: A dead receipt with no removal command is rejected
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T04:47:58.322Z'
id: SCEN-NEG-kibi-dead-review-receipts
type: scenario
---
Given a staged change that removes a symbol with a sibling verdict, when the staged check gives no command that removes the file, then the check of this behavior fails.
---
title: A full check merges concurrent collectors in rule order
status: active
expects: success
tags:
  - check
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-19T18:26:08.142Z'
id: SCEN-check-collectors-merge-fixed-order
type: scenario
---
Given a full check whose collectors answer in the opposite order of the rules, the findings are listed in the order of the rules.
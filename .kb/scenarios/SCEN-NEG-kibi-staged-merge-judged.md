---
title: A merge that breaks or drops a link and passes the staged check fails the contract
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
origin:
  kind: agent
  recorded_at: '2026-12-29T14:03:06.850Z'
id: SCEN-NEG-kibi-staged-merge-judged
type: scenario
---
Given a pending merge that leaves a link with a missing endpoint, or drops an implements link to a firm requirement, a kibi check --staged that exits zero or names no finding fails the test's assertions.
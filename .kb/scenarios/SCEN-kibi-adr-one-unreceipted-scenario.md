---
title: An ADR with one scenario that has no receipt is not tested
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T08:24:37.641Z'
id: SCEN-kibi-adr-one-unreceipted-scenario
type: scenario
---
Given a firm ADR specified by two scenarios, of which one is verified by an end-to-end test that passed and the other by a test that never ran, when kibi prove has run, then the ADR does not read tested and stays below its floor, while an ADR with only the passing scenario reads tested.
---
title: An ADR with one claim no certificate decides is not proved
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T08:24:39.314Z'
id: SCEN-kibi-adr-one-undecided-claim
type: scenario
---
Given an ADR with two claims, of which a certificate test proves only one, and another ADR whose one claim a certificate test proves but whose scenario has no end-to-end receipt, when kibi prove has run, then neither ADR reads proved: the first reads tested and the second does not read tested.
---
title: Jev is offered beside local semantics and declining it keeps the local offer
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T01:12:25.693Z'
id: SCEN-kibi-plugin-offer-jev
type: scenario
---
Given a set-up project with five prose documents and neither plugin configured, when kibi status runs, then both are offered and the Jev offer names the service and its key; after Jev is declined only local semantics is offered.

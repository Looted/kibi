---
title: An ADR without required_evidence takes its floor from firmness alone
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-23T08:24:41.042Z'
id: SCEN-kibi-adr-default-floor
type: scenario
---
Given ADRs without required_evidence that are firm by their own field, firm by having no agent origin, default by their own field, default by an agent origin, and approved but not firm, each with a scenario that no test ran, when kibi sync and kibi prove have run, then the firm ADRs require tested and are not satisfied, and the others require unverified, so an approval alone does not give an ADR the tested floor.
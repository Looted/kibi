---
title: Every host's hooks count an applied kb_supersede as a KB write and ignore a plan-only call or a dry run
status: active
expects: success
tags:
  - hooks
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:39.859Z'
id: SCEN-hooks-count-applied-supersede
type: scenario
---
Given a session in which kb_supersede is called once for a plan, once as a dry run and once with approvedPlanHash, when a host's hook reads the calls, only the applied call counts as a KB write that records a requirement.
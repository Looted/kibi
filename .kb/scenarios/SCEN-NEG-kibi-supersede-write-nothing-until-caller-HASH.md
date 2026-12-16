---
title: A supersede call applies a plan without the hash of the plan it returned
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:12.749Z'
id: SCEN-NEG-kibi-supersede-write-nothing-until-caller-HASH
type: scenario
---
Given a supersede call that carries no approvedPlanHash or a hash of another plan, applying it would write records the caller never saw. packages/cli/tests/consumer/supersede.test.ts checks that the call writes nothing and that a stale hash is refused.
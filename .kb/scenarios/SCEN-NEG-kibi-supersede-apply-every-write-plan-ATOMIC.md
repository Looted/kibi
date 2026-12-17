---
title: A supersede that fails part way leaves the old requirement closed and its links unmoved
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-16T15:09:46.422Z'
id: SCEN-NEG-kibi-supersede-apply-every-write-plan-ATOMIC
type: scenario
---
Given a plan whose second source write fails, a partial apply would leave the old requirement closed and its links where they were. packages/cli/tests/operations/apply-plan-atomic.test.ts checks that the edge, the shard and the store are unchanged and the journal is rolled back.
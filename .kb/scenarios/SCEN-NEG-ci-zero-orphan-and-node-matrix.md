---
title: Orphan test files and Bun or wrong-major Node runtime invocations are rejected
status: active
expects: rejection
tags:
  - negative-path
  - ci
origin:
  kind: agent
  approved_by: maintainer
  ref: 'Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.'
  recorded_at: '2026-12-21T19:01:28.136Z'
id: SCEN-NEG-ci-zero-orphan-and-node-matrix
type: scenario
---
Given an unscheduled .test.ts or .plt file or a runtime smoke invocation under Bun, Node < 22, or a mismatched --expect-node-major version, when the contract helpers execute, then they fail immediately naming the orphan test paths or invalid runtime.
---
title: The staged gate uses an invalid projection cache or leaves a partial cache file fails the contract
status: active
expects: rejection
tags:
  - negative-path
  - check
  - staged
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-18T16:59:27.192Z'
id: SCEN-NEG-staged-gate-projection-cache-validity-INVALID
type: scenario
---
Given the same caches, loading one of them into the scratch store, or leaving a half-written cache file behind, fails the test's assertions.
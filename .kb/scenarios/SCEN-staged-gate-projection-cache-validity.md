---
title: The staged gate projection cache validity holds
status: active
expects: success
tags:
  - check
  - staged
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-18T16:59:26.142Z'
id: SCEN-staged-gate-projection-cache-validity
type: scenario
---
Given a cache of another key, or one that is missing, damaged, partial or mismatched, the gate ignores it, projects fully and rewrites the cache through atomic file writes.
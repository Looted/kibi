---
title: A value REQ-write-takes-file-path-treat-src forbids is refused or not produced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-20T01:35:14.095Z'
id: SCEN-NEG-write-file-paths
type: scenario
---
Given a proof contract witness path or binding source file that is absolute or outside the workspace, when kb_upsert runs, then it is refused and nothing is written.

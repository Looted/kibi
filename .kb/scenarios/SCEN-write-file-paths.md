---
title: 'REQ-write-takes-file-path-treat-src: happy path'
status: active
expects: success
tags:
  - write-routes
origin:
  kind: agent
  recorded_at: '2026-12-20T01:35:12.411Z'
id: SCEN-write-file-paths
type: scenario
---
Given a write that takes a file path, when the path is sent as ./src/a.ts, src\a.ts, or (for kb_author_impact_review and kb_record) an absolute path inside the workspace, then the records and results equal those of src/a.ts. The awkward-point consumer suite sends every path property in each spelling and compares.

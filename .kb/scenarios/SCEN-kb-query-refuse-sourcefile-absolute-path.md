---
title: kb_query must refuse a sourceFile that is an absolute path outside the workspace with…
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:25.116Z'
id: SCEN-kb-query-refuse-sourcefile-absolute-path
type: scenario
---
Given an absolute sourceFile outside the workspace, when kb_query runs, then it fails with VALIDATION_FAILED, not retryable, and names the workspace.
---
title: kb_query must refuse a sourceFile that is an absolute path outside the workspace with…
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:26.095Z'
id: SCEN-NEG-kb-query-refuse-sourcefile-absolute-path
type: scenario
---
Given an absolute sourceFile outside the workspace, when kb_query runs, then it does not succeed with an empty entity list.
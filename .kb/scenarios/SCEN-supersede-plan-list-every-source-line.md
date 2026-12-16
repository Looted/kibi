---
title: A supersede plan lists each source line that names the superseded requirement and edits no source file.
status: active
priority: must
expects: success
tags:
  - supersede
origin:
  kind: agent
  recorded_at: '2026-12-16T15:10:01.457Z'
id: SCEN-supersede-plan-list-every-source-line
type: scenario
---
Given source files that name the requirement on several lines, when the plan is returned, then it lists each line with its file and line, a longer id that only starts with the requirement id is not listed, and after the plan is applied every source file is byte for byte as it was.
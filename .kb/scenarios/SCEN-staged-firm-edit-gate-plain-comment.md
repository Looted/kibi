---
title: A staged change of only a plain line comment in firm code needs no review
status: active
expects: success
priority: must
tags:
  - firmness
  - check
origin:
  kind: agent
  recorded_at: '2026-12-16T13:33:43.810Z'
id: SCEN-staged-firm-edit-gate-plain-comment
type: scenario
---
Given a staged change inside a JS or TS symbol that implements a current firm requirement, where the only difference is a plain `//` prose comment added, removed or reworded (a requirement id renamed inside one, say), when kibi check --staged runs with no receipt, then it reports no blocking firm-edit finding and notes the file in a non-blocking firm_edit_comment_only_skipped finding.
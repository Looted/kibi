---
title: kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with…
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:06.360Z'
id: SCEN-kb-query-sourcefile-kb-check-sourcefiles
type: scenario
---
Given a workspace file that a symbol records and the same file written as ./src/a.ts, as src\a.ts or as an absolute path inside the workspace, when kb_query sourceFile or kb_check sourceFiles names it, then the answer is the one the relative path gives.
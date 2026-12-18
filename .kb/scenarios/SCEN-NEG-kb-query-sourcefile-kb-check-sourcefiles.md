---
title: kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with…
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-18T13:11:07.289Z'
id: SCEN-NEG-kb-query-sourcefile-kb-check-sourcefiles
type: scenario
---
Given a file written as ./src/a.ts or src\a.ts, when kb_check sourceFiles scopes to it, then the findings are not hidden behind an omitted count and kb_query does not answer with no entities.
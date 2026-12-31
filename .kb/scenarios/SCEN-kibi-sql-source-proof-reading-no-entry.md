---
title: Files that no single entry covers are refused
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-29T05:06:09.806Z'
id: SCEN-kibi-sql-source-proof-reading-no-entry
type: scenario
---
Given files that no single kibi.schemas entry covers, or that two entries cover, when a source proof reads them, then it is refused and the refusal says what to change.
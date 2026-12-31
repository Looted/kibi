---
title: A planned entry or a text match cannot stand in for a declaration
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-29T21:11:47.698Z'
id: SCEN-NEG-kibi-planned-symbol-link
type: scenario
---
Given a file that shows a name as ambiguous or coarse, a directory, or a file no symbol extractor reads, when a planned entry names it, then the write is refused. Given a pending symbol whose name several declarations share or only the text of its file holds, when kibi sync --refresh-symbol-coordinates runs, then it stays pending.

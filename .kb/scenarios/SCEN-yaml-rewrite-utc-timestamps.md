---
title: A rewritten manifest keeps its timestamps in UTC with a Z
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T22:27:08.203Z'
id: SCEN-yaml-rewrite-utc-timestamps
type: scenario
---
Given a symbol manifest with unquoted timestamps, one in UTC and one with an offset, when kibi sync --refresh-symbol-coordinates rewrites it, then both are written in UTC with a Z designator.
---
title: A rewritten manifest has UTC timestamps with a Z, and an edit leaves the others as written
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T22:27:08.203Z'
id: SCEN-yaml-rewrite-utc-timestamps
type: scenario
---
Given a symbol manifest with unquoted timestamps, one in UTC, one with an offset and one with no zone, when kibi sync --refresh-symbol-coordinates rewrites it, then all are written in UTC with a Z designator. Given a fact and a symbol entry with timestamps written with an offset or no zone, when kibi upsert changes a title, a key beside a nested timestamp or a tag, then those timestamps stay as written. When kibi upsert is sent timestamps with an offset or no zone for a new fact and symbol, then their files and the query result hold them in UTC with a Z designator.
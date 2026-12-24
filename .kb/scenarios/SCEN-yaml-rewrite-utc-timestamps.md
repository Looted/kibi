---
title: A rewritten manifest has UTC timestamps with a Z, and an edit leaves the others as written
status: active
origin:
  kind: agent
  recorded_at: '2026-12-23T22:27:08.203Z'
id: SCEN-yaml-rewrite-utc-timestamps
type: scenario
---
Given a symbol manifest with unquoted timestamps, one in UTC, one with an offset and one with no zone, when kibi sync --refresh-symbol-coordinates rewrites it, then all are written in UTC with a Z designator. Given a fact whose front matter has timestamps with an offset and with no zone, when kibi upsert changes its title, then both timestamps stay as written.
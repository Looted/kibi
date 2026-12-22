---
title: One value given in two forms is recorded once
status: active
priority: must
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T16:47:13.335Z'
tags:
  - mcp
  - cli
  - agent-writes
id: SCEN-write-input-other-spellings-equal-copies
type: scenario
---
A write that gives one value in two forms, its keys in any order, records it once, and its result lists the copy it dropped. kb_record does the same for origin.ref with quote, rationale with why and properties.why with why.
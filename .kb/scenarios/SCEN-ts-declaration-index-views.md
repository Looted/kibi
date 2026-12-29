---
title: The TypeScript declaration index keeps unexported declarations internal and resolves a title to an exported one first
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:55:01.620Z'
id: SCEN-ts-declaration-index-views
type: scenario
---
Given a TypeScript file with exported, unexported, nested and private declarations, when the v1 and v2 extractors analyze it and coordinate enrichment looks titles up, then v1 lists only the exported ones, v2 marks the unexported and uniquely named nested ones as not exported, and neither lists a private class member.

The two-view TypeScript index test exercises it.

---
title: The TypeScript declaration index keeps unexported declarations internal and resolves a title to an exported one first
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T12:55:01.620Z'
id: SCEN-ts-declaration-index-views
type: scenario
---
Given a TypeScript file with exported, unexported, nested and private declarations, when links name them, then an unexported declaration, a member of an unexported class and a nested helper can be linked, a private member cannot, and a name shared with an unexported declaration resolves to the exported one.

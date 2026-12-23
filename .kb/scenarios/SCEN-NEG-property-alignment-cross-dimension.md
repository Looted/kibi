---
title: Cross-dimension property merges fall back to builtin and kb_check never invokes external providers
status: active
expects: rejection
tags:
  - negative-path
  - plugins
  - property-alignment
origin:
  kind: agent
  recorded_at: '2026-12-21T22:20:29.526Z'
id: SCEN-NEG-property-alignment-cross-dimension
type: scenario
---
## Context

Verifies that cross-dimension property merges (such as `seconds` to `bytes`) are rejected and fall back to the builtin provider, and that `kb_check` never invokes external property-alignment providers.
---
title: Expand @getkibi/runtime with layered ownership (domain -> engine -> operations) and decouple @getkibi/mcp from @getkibi/cli
status: accepted
firmness: firm
tags:
  - architecture
  - publishing
  - runtime
  - exports
origin:
  kind: human
  ref: 'Maintainer decision during /grill-me architecture review (2026-12-21): "Yes, but prefer expanding runtime, so there are less published packages." Approved implementation_plan.md Slice 9 superseding ADR-002.'
  approved_by: maintainer
  recorded_at: '2026-12-22T05:34:12.736Z'
id: ADR-runtime-layered-ownership
type: adr
---
## Context

ADR-002 originally exposed internal CLI modules through re-export entrypoints in `@getkibi/cli`, leaving `@getkibi/mcp` and `@getkibi/runtime` depending on `@getkibi/cli`.

## Decision

Expand `@getkibi/runtime` as the canonical shared runtime package owning the `domain -> engine -> operations` layering contract (`packages/runtime/src/layers.ts`), without introducing additional published npm packages. Adapters (`@getkibi/mcp`, `@getkibi/cli`, host plugins) consume `@getkibi/runtime` rather than importing CLI command modules or declaring `@getkibi/cli` dependencies in `@getkibi/mcp`.

## Why this changed

Maintainer approved expanding `@getkibi/runtime` instead of adding new npm packages and superseding ADR-002 so `@getkibi/mcp` decouples cleanly from `@getkibi/cli` and unused legacy dependencies (`js-yaml`, `gray-matter`, `cli-table3`, `commander`).

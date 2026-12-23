---
title: '@getkibi/runtime is the shared runtime surface and @getkibi/mcp does not depend on @getkibi/cli'
status: accepted
firmness: firm
tags:
  - architecture
  - publishing
  - runtime
  - exports
origin:
  kind: human
  ref: 'Maintainer decision (2026-12-21): "Yes, but prefer expanding runtime, so there are less published packages." Supersedes ADR-002. The current wording was approved by the maintainer decision of 2026-12-23: "Approve all as listed".'
  approved_by: maintainer
  recorded_at: '2026-12-23T09:19:34.536Z'
id: ADR-runtime-layered-ownership
type: adr
---
## Context

ADR-002 exposed internal CLI modules through re-export entrypoints in `@getkibi/cli`, and `@getkibi/mcp` depended on `@getkibi/cli` to reach them.

## Decision

`@getkibi/runtime` is the shared runtime surface that `@getkibi/mcp` imports; no further npm package is published for it. `@getkibi/mcp` declares no `@getkibi/cli` dependency and imports nothing from it.

The implementation modules stay in `@getkibi/cli`. `@getkibi/runtime` re-exports them, declares `@getkibi/cli` as a development dependency only and bundles that code into its build. The dependency points from runtime to CLI: `@getkibi/cli` does not depend on or import `@getkibi/runtime`.

No source file under `packages/runtime/src` imports a CLI command module directly (`packages/runtime/src/layers.ts`). The bundle still holds the command-module code that the re-exported CLI operations import. No layering inside the runtime is defined or enforced.

## Why this changed

`@getkibi/mcp` installs without the CLI package and the unused `js-yaml`, `gray-matter`, `cli-table3` and `commander` dependencies, and expanding `@getkibi/runtime` achieves that without another published package.

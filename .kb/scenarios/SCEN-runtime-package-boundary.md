---
title: The runtime and MCP sources stay inside the package boundary
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-22T23:52:08.880Z'
id: SCEN-runtime-package-boundary
type: scenario
---
Steps:

1. Read every source file under `packages/runtime/src`: none imports a CLI command module, by package specifier or relative path.
2. Read `packages/mcp/package.json`: it declares no `@getkibi/cli` dependency.
3. Read every source and test file under `packages/mcp`: none imports from `@getkibi/cli`.
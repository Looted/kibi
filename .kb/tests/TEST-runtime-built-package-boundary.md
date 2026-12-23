---
title: The built runtime and MCP packages load nothing from the CLI package
status: passing
verification_scope: integration
verification_perspective: consumer
text_ref: packages/runtime/tests/built-package-boundary.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T00:03:37.686Z'
id: TEST-runtime-built-package-boundary
type: test
---
Runs `packages/runtime/tests/built-package-boundary.test.ts` after `bun run build`: no JavaScript module in `packages/runtime/dist` or `packages/mcp/dist` imports or requires `@getkibi/cli`, so an installed MCP server loads nothing from the CLI package.
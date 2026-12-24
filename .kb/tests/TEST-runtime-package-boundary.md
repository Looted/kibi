---
title: Forbidden runtime and MCP imports are reported and the sources hold none
status: passing
verification_scope: unit
verification_perspective: internal
text_ref: packages/runtime/tests/layer-boundaries.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-22T23:47:56.672Z'
id: TEST-runtime-package-boundary
type: test
---
Runs `packages/runtime/tests/layer-boundaries.test.ts`: a forbidden import is reported for static imports, re-exports, side-effect imports, `require`, string and template `import()` and relative paths; comments and string contents are ignored; `packages/runtime/src` holds no CLI command import; `@getkibi/mcp` declares no forbidden dependency and its sources and tests import nothing from `@getkibi/cli`.
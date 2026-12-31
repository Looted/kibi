---
title: Two-view TypeScript declaration index tests
status: passing
tags:
  - symbols
  - typescript
  - traceability
origin:
  kind: agent
  recorded_at: '2026-12-29T12:54:51.874Z'
id: TEST-ts-two-view-symbol-index
type: test
---
packages/cli/tests/operations/ts-two-view-symbol-index.test.ts analyzes a file with exported, unexported, nested and private declarations. It checks which declarations each extractor version lists, which titles coordinate enrichment resolves, and that nested helpers leave their enclosing function a narrow link.
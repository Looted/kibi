---
title: A workspace file spelled any way is one workspace-relative path
status: pending
verification_scope: unit
origin:
  kind: agent
  recorded_at: '2026-12-18T12:58:42.283Z'
id: TEST-workspace-path-spellings
type: test
---
Proves workspaceRelativePath, normalizeSourceFile and kb_query read ./, backslash and absolute spellings of a workspace file as one relative path, and that an outside absolute path is refused. Tests: packages/cli/tests/workspace-path.test.ts and the source-changes and discovery-query mutation tests.
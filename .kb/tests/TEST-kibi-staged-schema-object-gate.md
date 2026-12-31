---
title: Staged migrations are judged against linked schema objects through the real CLI
status: active
sourceFile: packages/cli/tests/schema-objects/read.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-31T18:19:13.199Z'
id: TEST-kibi-staged-schema-object-gate
type: test
---
Given a Git tree with migrations, when its schema is read, then the objects and their hashes are those the tree holds, and a read that cannot be made is refused.
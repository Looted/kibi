---
title: 'Concurrent live source-mutation writers wait: half-written owner records, separate brief missing-owner windows and another user holder pid are not recovery states'
status: passing
verification_scope: integration
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-12-29T10:33:37.359Z'
id: TEST-source-mutation-lock-concurrent-writers-wait
type: test
---
Why: concurrent kb_upsert calls could answer with a false recovery-required error against a live lock. Recorded by an agent while fixing that defect. The tests are packages/cli/tests/operations-mutation/mutation/workspace-mutation-lock.test.ts (waiting on another live writer, publishing the owner record) and packages/cli/tests/commands/concurrent-source-lock.test.ts.
---
title: Hook paths, Cursor hooks and the Vibe guard ignore files of a nested checkout
status: passing
text_ref: packages/agent-core/tests/nested-checkout-paths.test.ts
verification_scope: integration
verification_perspective: internal
tags:
  - hooks
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-agent-hooks-nested-checkout
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T03:11:16.753Z'
id: TEST-agent-hooks-nested-checkout
type: test
---
A file below a nested Git checkout or Kibi workspace, or reached through a symlink leading out of the workspace, is not a workspace path for the shared hook path check; the Cursor hooks give no note and no follow-up for it, and the Vibe guard does not count it as a source edit.
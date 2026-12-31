---
title: Firm-edit verdicts are named before the review and a refusal carries the review to send
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-31T10:21:25.040Z'
id: TEST-firm-edit-verdicts-named
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-firm-edit-verdicts-named
      target: default
  success_policy: all_required_first_attempt
---
Through the installed commands, kb_check names the verdicts accepted for code older and newer than its rule, and each refused review (an unfounded assumption, keeps on older code, a missing conflictQuestion, an early holds) is answered by sending the returned input with its placeholders filled (packages/cli/tests/consumer/firm-edit-verdicts.test.ts). The same is checked in one process, with the branches the commands do not reach (packages/cli/tests/operations/firm-edit-verdicts-inprocess.test.ts).

A false pass would be a retry that is accepted only because the test rewrote more than the placeholders.

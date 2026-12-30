---
title: 'Consumer test: what an assumption is accepted on and how it is undone'
status: active
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-assumption-rollback-flow
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-30T07:37:04.655Z'
id: TEST-assumption-rollback-own-work
type: test
---
Runs packages/cli/tests/consumer/assumption-rollback-flow.test.ts, which drives kb_review_firm_edit, kibi check, kb_search and the Claude edit hook in temporary repositories and runs the roll-back commands they print. It would pass falsely if no assumption were recorded.
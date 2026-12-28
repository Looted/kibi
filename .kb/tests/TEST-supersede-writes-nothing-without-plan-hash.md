---
title: A supersede call without the plan hash writes nothing
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - supersede
text_ref: packages/cli/tests/consumer/supersede.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-supersede-writes-nothing-without-plan-hash
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T15:03:14.432Z'
id: TEST-supersede-writes-nothing-without-plan-hash
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f814ba299f2682a82402ec2d
    test_id: TEST-supersede-writes-nothing-without-plan-hash
    scope: end_to_end
    outcome: passed
    code_snapshot: 8aafbe128c97b7d1690d0ddfab23448d26344a3f54e24a3e2447f4945b76deff
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T23:07:27.410Z'
    finished_at: '2026-12-26T23:25:14.748Z'
    artifact_digest: 96437bff00ab98962902eef4bc6a11b699c6601c8263c87b44bc3f2ae1affa07
    contract_hash: ce925b0f0cfcff4c3cb9f6ae3a15a61e20424f9529717d91d2be3c6d7b0e0982
    binding_hash: 7e85d4ba8267788f6017a5449a3fc372c9645bb178f8fefeb650b94421b2ec6d
    fingerprint: b0a4d201b306d75b3e3e401137cf29483b0d371c5781e42e2b4efabc5bd35584
    fingerprint_components:
      contract: ce925b0f0cfcff4c3cb9f6ae3a15a61e20424f9529717d91d2be3c6d7b0e0982
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-supersede-writes-nothing-without-plan-hash
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that kibi supersede called without approvedPlanHash returns a plan and leaves the knowledge base and every source file byte for byte unchanged, and that a stale or different hash is refused with SUPERSEDE_PLAN_HASH_MISMATCH and writes nothing.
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
    receipt_id: PR-bf13fc84cd136ba366ea9723
    test_id: TEST-supersede-writes-nothing-without-plan-hash
    scope: end_to_end
    outcome: passed
    code_snapshot: 7b95d51c5418344c9115687e821c243621563840c21c9a0ac1322727f679fba6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T05:35:30.828Z'
    finished_at: '2026-12-25T05:36:40.469Z'
    artifact_digest: 32129a716ba094fc43ccd0b761753ec0e53a7652447e1abcc1de71aa3fa10611
    contract_hash: ce925b0f0cfcff4c3cb9f6ae3a15a61e20424f9529717d91d2be3c6d7b0e0982
    binding_hash: a43d464f8ee3ec5bbd357c8e17210c43725bb1614c0b084ccfebdfc298ba082c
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
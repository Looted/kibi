---
title: The staged check blocks a change at a macro place and no other
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-staged-macros-tests
      target: default
  success_policy: all_required_first_attempt
text_ref: packages/cli/tests/commands/check-staged-cfamily-macros.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-27T12:23:17.755Z'
id: TEST-cfamily-staged-macros
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c19a0dd75b6258b1074b29b9
    test_id: TEST-cfamily-staged-macros
    scope: end_to_end
    outcome: passed
    code_snapshot: c091a885e0fd6a49d0f58f564ad679b35b191b06dbd161a858057931c142fbb8
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T12:59:12.228Z'
    finished_at: '2026-12-29T13:00:51.046Z'
    artifact_digest: 4be761baa4717f25d32d291d79fff452c2d29a1c534a1a61bebdc081b35ad326
    contract_hash: 2c130cad3127a75354b86aede4cd1dbffc4108b28918d4ad68099c0bd249c827
    binding_hash: 2de6788a9a6149558532ab1b6d2ad36cd642aee7d2c23948bcbbba75d4681864
    fingerprint: 49647c53cbec265c96b3fcd1c8818138374af91263799b7ae898a205317045a9
    fingerprint_components:
      contract: 2c130cad3127a75354b86aede4cd1dbffc4108b28918d4ad68099c0bd249c827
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
      - symbol_id: SYM-cfamily-staged-macros-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Runs `kibi check --staged` in a repository that selects the tree-sitter plugin, on a C++ file with macros Kibi cannot read: edits elsewhere and moves pass without an impact policy, edits, removals and new macros at a place are refused, an authored impact review lets one through, and the review asks about a moved part.
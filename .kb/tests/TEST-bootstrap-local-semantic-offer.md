---
title: kibi plan-bootstrap offers local semantics only for five prose documents
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-local-semantic-offer
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:34.174Z'
id: TEST-bootstrap-local-semantic-offer
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-867541fd7476b6dd463aa4e6
    test_id: TEST-bootstrap-local-semantic-offer
    scope: end_to_end
    outcome: passed
    code_snapshot: 4e854c4b92d1bfd39c653e2a7a3a831851829a4bf1a90796730adb66ba5611d1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T17:46:58.139Z'
    finished_at: '2026-12-25T17:47:08.559Z'
    artifact_digest: 9f9991e1de57aae3a7d1103b1825fdb0329f71f9cbb3f1cee3d8f9fc47d6932e
    contract_hash: 3e964e9ee2b9ed08f8dd7aebf633afe715070122f4d9d2052767b3aae13196ff
    binding_hash: 179d28500857749dc8491c0eef3103a2db6ce072c1bdfaf4d96e600dd2f8e8d2
    fingerprint: e8b5efee83902bb1a76f616dc812aeb7a25f48d5d0e2983b10ae141ec0915274
    fingerprint_components:
      contract: 3e964e9ee2b9ed08f8dd7aebf633afe715070122f4d9d2052767b3aae13196ff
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
      - symbol_id: SYM-test-bootstrap-local-semantic-offer
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/bootstrap-local-semantic-offer.test.ts through the kibi CLI in a fresh consumer workspace.

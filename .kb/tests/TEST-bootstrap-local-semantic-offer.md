---
title: kibi plan-bootstrap never offers local semantics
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
    receipt_id: PR-2d00980228a552681a41afcb
    test_id: TEST-bootstrap-local-semantic-offer
    scope: end_to_end
    outcome: passed
    code_snapshot: f7fccf063540b0e60d719097fe856712314bcca09d6e722e55e338e11d6312bd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T08:59:36.772Z'
    finished_at: '2026-12-30T08:59:42.358Z'
    artifact_digest: 8eae8b919336e0f1605577220aff52e8c8918404114521a66504090e4a1eaeb6
    contract_hash: 3e964e9ee2b9ed08f8dd7aebf633afe715070122f4d9d2052767b3aae13196ff
    binding_hash: 62477f13a9ac89bcd86805c8ee6ea3877dc20678f4ae805d5e3b542ca87d20fb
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

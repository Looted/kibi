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
    receipt_id: PR-6f7f7a35d11f47d5d1998197
    test_id: TEST-bootstrap-local-semantic-offer
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: 3e964e9ee2b9ed08f8dd7aebf633afe715070122f4d9d2052767b3aae13196ff
    binding_hash: 19c801d0e9278b10bf2692b5b40e0aed651e0966fb09fa84fcbb9d58bcfe016d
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

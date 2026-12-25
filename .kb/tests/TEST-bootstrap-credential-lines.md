---
title: kibi plan-bootstrap withholds documentation lines that write out credentials
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-credential-lines
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-24T14:13:13.265Z'
id: TEST-bootstrap-credential-lines
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c0b121d5cbb4c138d59020b2
    test_id: TEST-bootstrap-credential-lines
    scope: end_to_end
    outcome: passed
    code_snapshot: 3a377d439cd6a89e19a00f7015bba907cc3490b6f12054ab45c7fbdd8cc68793
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T22:33:18.603Z'
    finished_at: '2026-12-25T22:34:52.454Z'
    artifact_digest: 4ba4ef01e687f3ad8c4cd02d85e3eb9defba2e329c600067bd587dfd2d218fb3
    contract_hash: 3c1d6de5a718d0ef94dd291a6c94107ee0b9821f14f73a1c2494c2c9b21723c2
    binding_hash: 11d4659ae2d8bbdd91c10c38b0cd380e2e3596ee82b899eeba8cc316a13b7389
    fingerprint: 50a2bdc5d948eaeeb0947a7b4c61ee47283f8690520d74cac71f9496e4870a46
    fingerprint_components:
      contract: 3c1d6de5a718d0ef94dd291a6c94107ee0b9821f14f73a1c2494c2c9b21723c2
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
      - symbol_id: SYM-test-bootstrap-credential-lines
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/bootstrap-credential-lines.test.ts through the kibi CLI in a fresh consumer workspace.

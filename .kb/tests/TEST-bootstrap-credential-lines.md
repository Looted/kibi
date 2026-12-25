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
    receipt_id: PR-9a99393aed6fd4c85c5416e0
    test_id: TEST-bootstrap-credential-lines
    scope: end_to_end
    outcome: passed
    code_snapshot: d69e44139d08b86006e9880e0b8f5a2aca37a27e0bd21fd0596deda8da1d1093
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T12:43:03.285Z'
    finished_at: '2026-12-25T12:44:24.800Z'
    artifact_digest: aaf50a6ec9c3056639bf9525f61d9d82b555b7a964dd54009ff5160437d02baa
    contract_hash: 3c1d6de5a718d0ef94dd291a6c94107ee0b9821f14f73a1c2494c2c9b21723c2
    binding_hash: 4a36422ef518131541c1e63fa134d37518d68ed9e261d8a73a939377ff28d02c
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

---
title: Concurrent check collectors merge in rule order
status: passing
priority: must
verification_scope: end_to_end
tags:
  - check
  - performance
origin:
  kind: agent
  recorded_at: '2026-12-19T18:26:09.081Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-collectors-merge-fixed-order
      target: default
  success_policy: all_required_first_attempt
id: TEST-check-collectors-merge-fixed-order
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-55f001da0a15d2fb8b35605c
    test_id: TEST-check-collectors-merge-fixed-order
    scope: end_to_end
    outcome: passed
    code_snapshot: b60200ed32fc3892f4565a083051f098e288701b3b1e825c418dea08ee026e27
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T18:28:43.980Z'
    finished_at: '2026-12-19T18:28:44.218Z'
    artifact_digest: a00dc3cfa75dad3b148704b01724b51086ac43ed06d7d4e75fcfdac1c91d9ee7
    contract_hash: 0a62875fa82c883c232c5ae2bd57458ed8378aa615f49f25f431c9e424447967
    binding_hash: 9759f65cf65ef9a1d7aba5da5b08e9c9571e85f792a59b5838ac90a0acbeb23d
    fingerprint: 733dc26f139917a1c644b9d2c447670158d9979cd20ccf6b96122cc1e9af8737
    fingerprint_components:
      contract: 0a62875fa82c883c232c5ae2bd57458ed8378aa615f49f25f431c9e424447967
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
      - symbol_id: SYM-test-check-collectors-merge-fixed-order
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs executeCheck with collectors that answer in reverse order and with failing collectors, and compares the findings order and the reported failure.
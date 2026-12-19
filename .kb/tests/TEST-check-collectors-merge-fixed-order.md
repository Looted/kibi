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
    receipt_id: PR-c8d25916f5d1d333f70585c1
    test_id: TEST-check-collectors-merge-fixed-order
    scope: end_to_end
    outcome: passed
    code_snapshot: 8d29f1a86968b99547c8f9e58d0e08d238537e51144f83b6e99ed2937029835f
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-19T21:20:26.417Z'
    finished_at: '2026-12-19T21:20:26.731Z'
    artifact_digest: 8ff6c8a7af360f913e8ee34483d6ef0ced41d737bf8b4cc283d0be8a7a0cd59c
    contract_hash: 0a62875fa82c883c232c5ae2bd57458ed8378aa615f49f25f431c9e424447967
    binding_hash: 7b6e99479b8dcfce9a3cefba341df42f9505493c28387ab7e4f4bdae2a1b4f0a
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
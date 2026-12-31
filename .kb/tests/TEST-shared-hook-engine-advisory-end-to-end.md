---
title: 'End-to-end: the shared hook engine only advises'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/hook-engine-advisory.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-hook-engine-advisory-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:48:37.477Z'
id: TEST-shared-hook-engine-advisory-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0c3e087ba7a4997dadec7f8d
    test_id: TEST-shared-hook-engine-advisory-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 4b14ec9098f7ee345c693d525016ffea86677d9635a53e2fbf207bbd7457c187
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T15:19:59.444Z'
    finished_at: '2026-12-31T15:20:02.644Z'
    artifact_digest: 0e4cb3b55d8f400807788d7a478eaad40459581cf4d19b90b5e34100780cff56
    contract_hash: d92bcddb96a763e35945d539b0a71b7cba88c45c057444a46e77a2909bc21737
    binding_hash: 2b5afe3816ffb499d4c06b1e025f88bd772df6031ff90ac1b76ede1094e9262e
    fingerprint: e51b0127ea0fc6a53ac9eb66dd9da010c8d996677a91d843415e3e807382ffd5
    fingerprint_components:
      contract: d92bcddb96a763e35945d539b0a71b7cba88c45c057444a46e77a2909bc21737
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
      - symbol_id: SYM-test-shared-hook-engine-advisory-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives a real Git checkout through the public entry point: every event, direct `.kb/` edits included, then the same events with the state directory a file, a symlink, locked or corrupted.
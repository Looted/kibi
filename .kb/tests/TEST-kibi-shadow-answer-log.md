---
title: Shadow answers are logged beside the built-in ones only when enabled
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-29T20:42:26.936Z'
id: TEST-kibi-shadow-answer-log
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shadow-answer-log
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-878e088f214198a39f283bb4
    test_id: TEST-kibi-shadow-answer-log
    scope: end_to_end
    outcome: passed
    code_snapshot: 0c97aec79bd60352014f9247bbfeac082b14e830ccfe73499776a4f913d1934a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-29T22:43:38.997Z'
    finished_at: '2026-12-29T22:43:44.500Z'
    artifact_digest: 6e4f82b9533c3d87afeb7cdceb8de745a23605eebba69058a395f13ee19c10ea
    contract_hash: 942da95e41b0f940ca206ac92c59ce61635478b62c472e827e892f3b1df8d494
    binding_hash: e3810ef9e924824c38eb62f7064b291fc140b4a8e77d18e98968ddb9604791b7
    fingerprint: eea5991158b0f9f8012b8349107012d2f4c33652cbf843a54582409e4a10e536
    fingerprint_components:
      contract: 942da95e41b0f940ca206ac92c59ce61635478b62c472e827e892f3b1df8d494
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
      - symbol_id: SYM-test-shadow-answer-log
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/shadow-log.test.ts through the kibi CLI with the real local semantic plugin, and packages/cli/tests/plugins/shadow-log.test.ts for each capability.
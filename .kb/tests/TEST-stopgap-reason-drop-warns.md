---
title: A rewritten reason that drops a stopgap sentence is warned
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
origin:
  kind: agent
  recorded_at: '2026-12-08T23:33:33.161Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-stopgap-reason-drop-warns
      target: default
  success_policy: all_required_first_attempt
id: TEST-stopgap-reason-drop-warns
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9396fdb21ebd14ca66362859
    test_id: TEST-stopgap-reason-drop-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 37c52f6208bd0fc02266ecf714172e74d4bd503bc02f34e2975e62d70720c621
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T15:00:44.938Z'
    finished_at: '2026-12-10T15:01:11.119Z'
    artifact_digest: f2c2de955d7611113eb30e2fd5f8dc1df1ee598affe71939818690c5513422df
    contract_hash: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
    binding_hash: 0461252eed8a51ffd17b284db2225ad259afa9b318f9cd72cecc44481a7e6d0b
    fingerprint: fc3e21966dbcea1ea2ce1011a678a3e67487318bbefd2c7c6db9bae4779f0b21
    fingerprint_components:
      contract: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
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
      - symbol_id: SYM-test-stopgap-reason-drop-warns
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-stopgap-reason-drop-warns through kb_upsert on a throwaway knowledge base: an update that rewrites a reason and drops its stopgap sentence is warned, quoting that sentence, and one that keeps the sentence, records rests_on, or never had a stopgap is not.

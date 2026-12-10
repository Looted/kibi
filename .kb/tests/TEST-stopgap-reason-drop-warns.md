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
    receipt_id: PR-0a29c98106aa563f9f1f8cf2
    test_id: TEST-stopgap-reason-drop-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 848eaf1989203c9524a95a5cee1e50634acd28645ca00564a1a57d8caad7482a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T18:50:41.261Z'
    finished_at: '2026-12-10T19:03:49.916Z'
    artifact_digest: 48a0f4cfe87c18d0f3ff0e5db7e3099488274fa72d28242ccfd7cc69a0ea9619
    contract_hash: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
    binding_hash: 61efe54fe0eff954e274761603c6aa6236737c6ebeaa6cc5c225115343f7495f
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

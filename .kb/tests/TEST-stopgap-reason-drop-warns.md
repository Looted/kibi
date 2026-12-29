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
    receipt_id: PR-ffe64ac14c016b4539ec5e01
    test_id: TEST-stopgap-reason-drop-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:41.371Z'
    finished_at: '2026-12-29T19:08:33.845Z'
    artifact_digest: e6296982e8ac385d6b52f4a87423b39d64ebb783373456ed9113dd6cb1ef5926
    contract_hash: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
    binding_hash: fc7ab68f0ffe258a7f17ce44691b0731639f9fe9ee0f00d0dbb188868975bf7d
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

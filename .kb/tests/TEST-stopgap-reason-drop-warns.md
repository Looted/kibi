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
    receipt_id: PR-f27342c7d25ab1a00eefdbe6
    test_id: TEST-stopgap-reason-drop-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 563cd67c0fdb629843b7199f44b3be739f95d0da30125674154d55ed77d3e464
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T08:15:25.963Z'
    finished_at: '2026-12-11T08:15:57.237Z'
    artifact_digest: e765c4b56ce53d95a95dfa340d801b1ac2a91d7d10004a06887513736eb309a7
    contract_hash: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
    binding_hash: c986be7a36a829a3e1a1ec60002289640b2f63e72e850e9f5eebd771854bf53f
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

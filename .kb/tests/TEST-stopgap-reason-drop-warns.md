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
    receipt_id: PR-d1feb7bbc0d308e22aa58944
    test_id: TEST-stopgap-reason-drop-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 900bf71821ee3e54bf7430d02dad09e7ff292f2151a2a8096be64c5459d0ddad
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T07:51:15.168Z'
    finished_at: '2026-12-11T07:51:47.908Z'
    artifact_digest: ffa5e37cdd18ff3748eb374e93cc4e11ada58e88a2e228f664cd9db1afbd3c79
    contract_hash: 9ff894be73e79ccd94e32b1eade234a6f705251fa336b392d405f7bb56712120
    binding_hash: adf66db71c9ddcaf01fa5a7b9fde869b23933a9be19f6ebce5c282a9a176fa88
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

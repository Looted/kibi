---
title: kb_search keeps a requirement from a quarantined source and names its remedy
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-source-quarantine-unit
      target: default
    - symbol_id: SYM-test-decision-corpus-lenient-front-matter
      target: default
    - symbol_id: SYM-test-sync-cache-remediation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:04:42.808Z'
id: TEST-search-quarantined-source-visible
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-31e90fc3daccb580ed1afdbc
    test_id: TEST-search-quarantined-source-visible
    scope: end_to_end
    outcome: passed
    code_snapshot: 4ca23ac00c9d0289d6f55f77adc1bc25e0e293c5653192ae38e81bf847ad4150
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T09:32:53.146Z'
    finished_at: '2026-12-19T09:33:04.249Z'
    artifact_digest: c54a84430ef11b4509380233cdad9d2c0e8b979f138f5f60a55d8cf3cfe7f9a8
    contract_hash: 3f8725893dd416d82553d611ec8cca5429191aedf0ba22e26af5b2d0d6a1631c
    binding_hash: 7c5d737011cc4a067a162b84299c7b42270c2769704a263242f8dc2fac8467b7
    fingerprint: 306cc148d1dfd6a9f144cffed64a5c927d683d0f621d510c6e6c38e278d246ff
    fingerprint_components:
      contract: 3f8725893dd416d82553d611ec8cca5429191aedf0ba22e26af5b2d0d6a1631c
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
      - symbol_id: SYM-test-kibi-source-quarantine-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-decision-corpus-lenient-front-matter
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-sync-cache-remediation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that a requirement whose source is quarantined stays in kb_search with a note naming the file and its fix.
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
    receipt_id: PR-c839012ee6eb7c6ece13deca
    test_id: TEST-search-quarantined-source-visible
    scope: end_to_end
    outcome: passed
    code_snapshot: 097ab429350dc25f0baf7d4cdcf6739cc0aab278e38b547cc338ee83567900be
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T02:39:33.271Z'
    finished_at: '2026-12-22T03:03:52.272Z'
    artifact_digest: e1b72645ab52e645117e5da9f70da1b6176e49021c7918c3f345bd76f0c010b0
    contract_hash: 3f8725893dd416d82553d611ec8cca5429191aedf0ba22e26af5b2d0d6a1631c
    binding_hash: 102e57df9b33ed2cdacf60b0333e981b8f9d897b8fde6b1d13fef184c5dccd9e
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
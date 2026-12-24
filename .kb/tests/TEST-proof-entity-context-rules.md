---
title: The entity context rules shall be entity-context-missing and entity-context-acknowledged, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-entity-context-rules
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-entity-context-rules
  proves:
    - CLAIM-B3FD178F3940E1E5
origin:
  kind: agent
  recorded_at: '2026-10-28T11:04:56.249Z'
id: TEST-proof-entity-context-rules
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-668fc0e5ff78ccabfa4d95d7
    test_id: TEST-proof-entity-context-rules
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 98de3d74d7d5c440d07142e60746bf49e6ce3b107fcdef97e6a5406addd5755d
    binding_hash: eb0efb514bd50c6fd57124d1544a5407464da922fe0dfa567f40d634d1d2119e
    fingerprint: f427a3ea9d2a9b91a7463f265d6f68d9f1e89cb72d817941e4c7ed2811dd3a3a
    fingerprint_components:
      contract: 98de3d74d7d5c440d07142e60746bf49e6ce3b107fcdef97e6a5406addd5755d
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
      - symbol_id: SYM-proof-entity-context-rules
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-entity-context-rules
      domain:
        symbol_id: SYM-const-entity-context-rules
        members:
          - entity-context-missing
          - entity-context-acknowledged
      results:
        - member: entity-context-missing
          outcome: passed
        - member: entity-context-acknowledged
          outcome: passed
    certificate_digest: a81872e5985165998226960b57176786cd06b709aa7df965d73b0088c7cd440d
    claim_bindings:
      - claim_key: CLAIM-B3FD178F3940E1E5
        requirement_id: REQ-kb-entity-context-rule-ids
        fact_id: FACT-entity-context-rules
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - entity-context-acknowledged
            - entity-context-missing
---
Proves that the entity context rules shall be entity-context-missing and entity-context-acknowledged, against the code Kibi reads at ingest.
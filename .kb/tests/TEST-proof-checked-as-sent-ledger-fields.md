---
title: The ledger fields that kb_upsert derives and replaces when a write sends them, by an exhaustive proof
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
    - symbol_id: SYM-proof-checked-as-sent-ledger-fields
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-const-ledger-contract-fields
  proves:
    - CLAIM-2811869BCED204D6
origin:
  kind: agent
  recorded_at: '2026-11-16T11:03:11.951Z'
id: TEST-proof-checked-as-sent-ledger-fields
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4fd53a1421d32b998f2b57f5
    test_id: TEST-proof-checked-as-sent-ledger-fields
    scope: unit
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: fcc528e1775889af70b5ea2a4948f6b88dca4fbe9a5afe402227e508e0847d6e
    binding_hash: 993dc86a8d31a1fda63855aef76081e1ddd7c09ff5747c9df573e0ac802c4057
    fingerprint: c301ea643e62cddfa19b400d9086cad1b4fd7620d79f09d57f04f5b28fe955be
    fingerprint_components:
      contract: fcc528e1775889af70b5ea2a4948f6b88dca4fbe9a5afe402227e508e0847d6e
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
      - symbol_id: SYM-proof-checked-as-sent-ledger-fields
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
      test_id: TEST-proof-checked-as-sent-ledger-fields
      domain:
        symbol_id: SYM-const-ledger-contract-fields
        members:
          - semantic_inventory_version
          - semantic_source_field
          - semantic_source_hash
          - logic_claims
      results:
        - member: semantic_inventory_version
          outcome: passed
        - member: semantic_source_field
          outcome: passed
        - member: semantic_source_hash
          outcome: passed
        - member: logic_claims
          outcome: passed
    certificate_digest: 5f1f69d7b75f7d5ed90948fa66fd3120f6acf76e113e467857e209a60b8d4c2b
    claim_bindings:
      - claim_key: CLAIM-2811869BCED204D6
        requirement_id: REQ-kb-upsert-derives-proposition-ledger
        fact_id: FACT-kb-upsert-checked-as-sent-fields
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - logic_claims
            - semantic_inventory_version
            - semantic_source_field
            - semantic_source_hash
---
Proves that the ledger fields that kb_upsert derives from the prose, and replaces when a write sends them, are exactly semantic_inventory_version, semantic_source_field, semantic_source_hash and logic_claims, against the code Kibi reads at ingest.
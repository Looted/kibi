---
title: The canonical facts path shall be .kb/facts, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-canonical-facts-path
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-canonical-CANONICAL_ENTITY_PATHS
    export: CANONICAL_ENTITY_PATHS.facts
  proves:
    - CLAIM-39F74AD8BD77527F
origin:
  kind: agent
  recorded_at: '2026-10-28T22:35:54.001Z'
id: TEST-proof-canonical-facts-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-08ea7b16a22c28dd09cdd5a9
    test_id: TEST-proof-canonical-facts-path
    scope: unit
    outcome: passed
    code_snapshot: 96c22ea993af97cc072a0efb9aacf75b143422149cc686d8a1fe876dcb4c8356
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T04:57:08.853Z'
    finished_at: '2026-12-29T05:05:07.497Z'
    artifact_digest: 45d089821a9402b94d4ed077209f00e39c835034e8762fe73ffb4d74930906d3
    contract_hash: 5a42bc4a55d45881fd51c61592ea807b7058b3b4f5820ff06946ce6479e1706d
    binding_hash: 12f6784fa71b8e09a7058d542ab4decfbc75e798ccf3f62bb78529b8ea7e6773
    fingerprint: fa0f4fde54ca6fd23a7fbfa508f430aa6dc9de6ecb8915460e753b4e6d70746e
    fingerprint_components:
      contract: 5a42bc4a55d45881fd51c61592ea807b7058b3b4f5820ff06946ce6479e1706d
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
      - symbol_id: SYM-proof-canonical-facts-path
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-canonical-facts-path
      pattern:
        symbol_id: SYM-canonical-CANONICAL_ENTITY_PATHS
        type: string
        value: .kb/facts
    certificate_digest: 1342b4d3aced4783742c477ba6974a5283f060a7d97ed356e19098a8f2346d79
    claim_bindings:
      - claim_key: CLAIM-39F74AD8BD77527F
        requirement_id: REQ-cli-kb-entity-paths
        fact_id: FACT-canonical-facts-path
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/facts
---
Proves that the canonical facts path shall be .kb/facts, against the code Kibi reads at ingest.
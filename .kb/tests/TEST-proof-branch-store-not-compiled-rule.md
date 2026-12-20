---
title: The uncompiled branch store rule shall be branch-store-not-compiled, by a regex proof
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
    - symbol_id: SYM-proof-branch-store-not-compiled-rule
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-branch-store-not-compiled-rule
  proves:
    - CLAIM-EC8F5A3054D07502
origin:
  kind: agent
  recorded_at: '2026-10-28T20:43:36.778Z'
id: TEST-proof-branch-store-not-compiled-rule
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5d9de5109bd8563f84c528fe
    test_id: TEST-proof-branch-store-not-compiled-rule
    scope: unit
    outcome: passed
    code_snapshot: f824a906afb4f6da1c96766eaa652aada7cb4513e138317a4a1873187e189e53
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T01:16:21.179Z'
    finished_at: '2026-12-20T02:01:50.894Z'
    artifact_digest: 8301ca608e170cb0a7e459cc4c0bb46703cad6a7919a1006255881a211fd70ee
    contract_hash: b7827d1bf40fd95bf5e5938500aaa9f34fa197d217c32aa8fbf2c3711f49b3d9
    binding_hash: a7ac1f98995d1b4207f12bcab26713349ba39e9f90dad0be37e147ef76c8233c
    fingerprint: 66016d2b76177e0c3727d0954ba867aede30b113a654e0f14c6190be6c92792d
    fingerprint_components:
      contract: b7827d1bf40fd95bf5e5938500aaa9f34fa197d217c32aa8fbf2c3711f49b3d9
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
      - symbol_id: SYM-proof-branch-store-not-compiled-rule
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
      test_id: TEST-proof-branch-store-not-compiled-rule
      pattern:
        symbol_id: SYM-const-branch-store-not-compiled-rule
        type: string
        value: branch-store-not-compiled
    certificate_digest: 1d3804982bfb33b306a7fcee092c827724864fdcd40ef0fd5ee13901f22cabd6
    claim_bindings:
      - claim_key: CLAIM-EC8F5A3054D07502
        requirement_id: REQ-branch-store-settings
        fact_id: FACT-branch-store-not-compiled-rule
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: branch-store-not-compiled
---
Proves that the uncompiled branch store rule shall be branch-store-not-compiled, against the code Kibi reads at ingest.
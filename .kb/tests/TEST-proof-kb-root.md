---
title: The KB folder shall be .kb, by a regex proof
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
    - symbol_id: SYM-proof-kb-root
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-canonical-KB_ROOT
  proves:
    - CLAIM-918401B32051F8C1
origin:
  kind: agent
  recorded_at: '2026-10-28T19:01:09.046Z'
id: TEST-proof-kb-root
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ea421e755dae132e8b0cacc5
    test_id: TEST-proof-kb-root
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: 64bf1f34501404e6150f58f56d56df001bca96ac21a30bc25b49470e7aecce72
    binding_hash: 2c50ce20041547d268332df73596d8b7e83b7c481eec54c8eae1fb65cb19b88e
    fingerprint: 79eef52eef8cc4cd68c09781d2a6f1e9eb0dab5174d3e05b3386bcea8a7b4bfe
    fingerprint_components:
      contract: 64bf1f34501404e6150f58f56d56df001bca96ac21a30bc25b49470e7aecce72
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
      - symbol_id: SYM-proof-kb-root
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
      test_id: TEST-proof-kb-root
      pattern:
        symbol_id: SYM-canonical-KB_ROOT
        type: string
        value: .kb
    certificate_digest: 9de017b6742c8ee92a8dc11ed0bfa5f338f24394d05bb4da29b5f82a8132e934
    claim_bindings:
      - claim_key: CLAIM-918401B32051F8C1
        requirement_id: REQ-cli-kb-layout-paths
        fact_id: FACT-kb-root
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb
---
Proves that the KB folder shall be .kb, against the code Kibi reads at ingest.
---
title: The dangling source path check rule shall be source-path-dangling, by a regex proof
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
    - symbol_id: SYM-proof-source-path-dangling-rule
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-source-path-dangling-SOURCE_PATH_DANGLING_RULE
  proves:
    - CLAIM-9573897FBAE210B4
origin:
  kind: agent
  recorded_at: '2026-10-28T17:27:52.198Z'
id: TEST-proof-source-path-dangling-rule
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-998ed7eaae3d1b3313f66b7b
    test_id: TEST-proof-source-path-dangling-rule
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: b4fafd8920e32f5af7ec2567a5eb18126d9345b044e83326f6270c7edaed6e50
    binding_hash: 854278092ea08a7fdacf83fb843b23a88a56a242b3352f2b97dc48975802e14a
    fingerprint: d516889059d84de040fd1e12666e8651b12fa3b5c0d7c49642364cdf57d83b0a
    fingerprint_components:
      contract: b4fafd8920e32f5af7ec2567a5eb18126d9345b044e83326f6270c7edaed6e50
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
      - symbol_id: SYM-proof-source-path-dangling-rule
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
      test_id: TEST-proof-source-path-dangling-rule
      pattern:
        symbol_id: SYM-source-path-dangling-SOURCE_PATH_DANGLING_RULE
        type: string
        value: source-path-dangling
    certificate_digest: ae751f46f28935307be9c5b160495d74a742405897e7c249c6b0fa753bb7041d
    claim_bindings:
      - claim_key: CLAIM-9573897FBAE210B4
        requirement_id: REQ-kibi-source-path-codes
        fact_id: FACT-source-path-dangling-rule
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: source-path-dangling
---
Proves that the dangling source path check rule shall be source-path-dangling, against the code Kibi reads at ingest.
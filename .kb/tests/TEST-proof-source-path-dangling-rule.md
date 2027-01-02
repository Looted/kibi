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
    receipt_id: PR-093e9bf13dadd3ebd78caeaf
    test_id: TEST-proof-source-path-dangling-rule
    scope: unit
    outcome: passed
    code_snapshot: b13117e1c9656d58f72b093f8767c50fe39cab125a708151a23fc4aec807aaa9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:32:49.588Z'
    finished_at: '2027-01-02T02:39:35.473Z'
    artifact_digest: 24dcd89ace650cce9ccb97d55f93105f231bd1a9a2feb2f1a1228b7c1cd9355d
    contract_hash: b4fafd8920e32f5af7ec2567a5eb18126d9345b044e83326f6270c7edaed6e50
    binding_hash: 36ef05db92433d1782454960ecf0467452c43aac5773432851c63e7a9008b037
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
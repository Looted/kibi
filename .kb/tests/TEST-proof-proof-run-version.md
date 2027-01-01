---
title: The proof run version shall be kibi.proof-run.v1, by a regex proof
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
    - symbol_id: SYM-proof-proof-run-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-proof-run-version
  proves:
    - CLAIM-BC55CA4697B8540B
origin:
  kind: agent
  recorded_at: '2026-10-28T10:54:49.228Z'
id: TEST-proof-proof-run-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f8ff5684637caa691357959e
    test_id: TEST-proof-proof-run-version
    scope: unit
    outcome: passed
    code_snapshot: 95cf0ae8ed48a0ee9f562e34fa6741a5d9486ac236fdc198a0a6dfae99f3954b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T09:51:05.185Z'
    finished_at: '2027-01-01T09:51:11.859Z'
    artifact_digest: d8d18164b85fb5c18b38b883318ece2826beb9215153978744fda53ff8972f27
    contract_hash: c1e675af355feb87f904dae15b1efd6238ca009ff4cf032a59cc60f2dff4c655
    binding_hash: e0799e087405461d884adf1c30b66ed35668485f74e4d8ebc3c02e5fdc98ff5a
    fingerprint: 5a990ddb4e5a7589f4a4f8054eccede6636c9dd82dc25e72c366be8cb9854e7d
    fingerprint_components:
      contract: c1e675af355feb87f904dae15b1efd6238ca009ff4cf032a59cc60f2dff4c655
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
      - symbol_id: SYM-proof-proof-run-version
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
      test_id: TEST-proof-proof-run-version
      pattern:
        symbol_id: SYM-proof-run-version
        type: string
        value: kibi.proof-run.v1
    certificate_digest: d7c9b9b250c53d5ca4165434892ce5342a37d946d490e5e91b525fc90747eebf
    claim_bindings:
      - claim_key: CLAIM-BC55CA4697B8540B
        requirement_id: REQ-kibi-proof-protocol-versions
        fact_id: FACT-proof-run-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.proof-run.v1
---
Proves that the proof run version shall be kibi.proof-run.v1, against the code Kibi reads at ingest.
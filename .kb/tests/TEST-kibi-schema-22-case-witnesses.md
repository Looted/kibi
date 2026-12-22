---
title: The schema 22 upgrade rewrites nothing and warns that older releases quarantine a test with case_witnesses
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-schema-22-case-witnesses
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T18:38:02.758Z'
id: TEST-kibi-schema-22-case-witnesses
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9788afe320d44fb814a234e9
    test_id: TEST-kibi-schema-22-case-witnesses
    scope: end_to_end
    outcome: passed
    code_snapshot: e7b2245bb442f3a5a82ade7c9b0fd83dfa50fd2a03b6a3715ded57e8912f0663
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T11:54:37.989Z'
    finished_at: '2026-12-21T11:54:39.400Z'
    artifact_digest: 729336602f4b2da72439c3327b3ba7f73ccfc220bf959655875df68b4107c277
    contract_hash: e2f83aa1b73e7dea482a4eb6416c284f905e93a9c76949e5881ffd50172fa2da
    binding_hash: fcceb1c8b6153bc8ff7ba41b053071a7615132211a676373fe7281eec4086904
    fingerprint: 5e4ff307f28e4190f36f0082e0f5cd65864102059f7bb96554322294aa32b026
    fingerprint_components:
      contract: e2f83aa1b73e7dea482a4eb6416c284f905e93a9c76949e5881ffd50172fa2da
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
      - symbol_id: SYM-test-kibi-schema-22-case-witnesses
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-schema-22-case-witnesses: the schema 22 note says what case_witnesses is for and ends with Nothing is written, a schema 21 knowledge base runs only that step and prints only that note in both the dry run and the apply, and the step list ends with case-witnesses-v22.
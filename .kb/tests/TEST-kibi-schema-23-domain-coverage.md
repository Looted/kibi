---
title: The schema 23 upgrade rewrites nothing and warns that older releases ignore domain_source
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
    - symbol_id: SYM-test-kibi-schema-23-domain-coverage
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T15:03:50.851Z'
id: TEST-kibi-schema-23-domain-coverage
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-248f26cff0cf623c7b5299fd
    test_id: TEST-kibi-schema-23-domain-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 0064cfe39827977a756076c6845afa5c7e62681b9243c5775ac3794ea6fb8522
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T06:49:10.912Z'
    finished_at: '2026-12-23T06:49:17.534Z'
    artifact_digest: d556e704798ff7e2acc82c71d74297130dadc5718c40dc9077dfe9c7d24ae1a2
    contract_hash: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
    binding_hash: 468dd155d9913f5fd17581868f7d464130d84f94a4b1e2b3cda8bec0c7c57df1
    fingerprint: 9d2e01aa32c486a5050c89143982d3128d8e5428a5cba24f32611622249675c1
    fingerprint_components:
      contract: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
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
      - symbol_id: SYM-test-kibi-schema-23-domain-coverage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the schema upgrade planner with mocked storage from schema 22 and from every older schema, and checks that the domain coverage note is printed once in the dry run and in the apply, that the step writes only the manifest version, and that the latest schema stays quiet. A false pass would be a note that is built but never printed.

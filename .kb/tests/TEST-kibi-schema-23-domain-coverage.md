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
    receipt_id: PR-2e54c4b40e3ad987a016b885
    test_id: TEST-kibi-schema-23-domain-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:52.599Z'
    finished_at: '2026-12-30T03:00:57.462Z'
    artifact_digest: 08c643936baedb961b29932a17c278c1817fdfc346046d0f0895f4596c7de782
    contract_hash: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
    binding_hash: f65f9aabae406eb3f0dc06f0eeefab526f3d21fe9ce67360e2fcd292939899f7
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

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
    receipt_id: PR-43b5ca5a7b690929133efa1c
    test_id: TEST-kibi-schema-23-domain-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
    binding_hash: 68ecbe27932f76810b93a585d40bad8df9be230820eaea1fb3329ed4327e365c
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

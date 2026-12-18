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
    receipt_id: PR-0afc236e09e206b0b1e9e269
    test_id: TEST-kibi-schema-23-domain-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 313f5e7d812d76f5837c34ab74ca389b28af2dd15144876e7cd3406de1bedee5
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T19:37:18.920Z'
    finished_at: '2026-12-18T19:51:13.992Z'
    artifact_digest: 4944111fdb7fd79377ed8d24636c4be9eccfde4c3c12bb55d2cdbf59f60b9cc3
    contract_hash: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
    binding_hash: e542e8f104d9a75479adaa68a2488023a9f87ee5a597f148e904e9c1baca5404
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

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
    receipt_id: PR-540ad8475274597fd0eca718
    test_id: TEST-kibi-schema-23-domain-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 649351f98d4d09ba69a13f8dbb66c18bfe6f29cb6be9fd26378e3c0caf5a590f
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T15:06:25.547Z'
    finished_at: '2026-12-18T15:06:34.873Z'
    artifact_digest: 07c28d9e87f6a2fbe6101d026434b0c1ed5c86fbf8651f5cd7fc44ca2e71e33a
    contract_hash: 6844aecec93a3e408efdc1e1723574b79a427fc35ed97b998d5598d7510ca4d8
    binding_hash: a5cf1ea70eb914d1bd60b65ee0eb7dd933685704f12646ffa66f35b522c871b4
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

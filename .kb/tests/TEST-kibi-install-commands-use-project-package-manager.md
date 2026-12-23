---
title: Install commands follow the project's package manager tests
status: active
priority: should
tags:
  - cli
  - install
  - package-manager
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-install-commands-package-manager
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T18:29:48.994Z'
id: TEST-kibi-install-commands-use-project-package-manager
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6fa30e5c8cc560ba6276ea09
    test_id: TEST-kibi-install-commands-use-project-package-manager
    scope: end_to_end
    outcome: passed
    code_snapshot: f0c79d269a9185e8f4012adf136fcd0ac09fbb4b808694333a84c9a3bf8d2893
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T07:56:21.330Z'
    finished_at: '2026-12-23T07:56:21.975Z'
    artifact_digest: 93ea9bc065d6b734537239c1857467c9a49877c9db1927a26754483d4be62c5e
    contract_hash: 2c895349b3e7c4592e0a05e797701221671902c936fbd823a306031ca25f3328
    binding_hash: ce8cb2058f206d69b81bc3d7960ef9d802cb6b77e5f89ee4ecbdb2c3eb6b18b7
    fingerprint: a0739588c2ebb80bc76c23d765ca575a078a8c7464ec4b0001ecdf0e547f8239
    fingerprint_components:
      contract: 2c895349b3e7c4592e0a05e797701221671902c936fbd823a306031ca25f3328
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
      - symbol_id: SYM-test-kibi-install-commands-package-manager
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the package-manager detection tests, the plugin and SWI-Prolog bundle message tests and the grammar pack install line tests.
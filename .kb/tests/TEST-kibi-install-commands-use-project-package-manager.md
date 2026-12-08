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
    receipt_id: PR-6b4682fcfda9a3a308d3c39b
    test_id: TEST-kibi-install-commands-use-project-package-manager
    scope: end_to_end
    outcome: passed
    code_snapshot: e2cba368dc6be8e850d1804e4c0a8b4cd8f3fc27a131b3c27febdb2699f058a4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-08T19:37:37.871Z'
    finished_at: '2026-12-08T19:37:38.281Z'
    artifact_digest: 587fad2f8d438c8a5b06347ff3ab21e6f0d2e4613d2064e9dce6586a04f13021
    contract_hash: 2c895349b3e7c4592e0a05e797701221671902c936fbd823a306031ca25f3328
    binding_hash: 36590d0b0d98fccffc185c51f9aea98c1b3d0a55bc0d05e2ed710aeeefb71d45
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
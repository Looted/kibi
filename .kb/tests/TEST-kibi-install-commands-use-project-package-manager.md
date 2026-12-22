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
    receipt_id: PR-f1f70df287b3e32b5cdf19cb
    test_id: TEST-kibi-install-commands-use-project-package-manager
    scope: end_to_end
    outcome: passed
    code_snapshot: 56cbdbc029050cbe192b379b3bfb2799c8bcd54042c79879aecada5ee9e59002
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:58:12.456Z'
    finished_at: '2026-12-20T06:58:13.184Z'
    artifact_digest: 03403e4e790fe4e5aafbc615a765d00c5a1b2fc744c9e48c0bac0da20ecd4908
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
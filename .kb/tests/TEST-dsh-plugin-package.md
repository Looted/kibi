---
title: dsh package contract
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T01:38:36.447Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-dsh-package-contract
      target: default
  success_policy: all_required_first_attempt
id: TEST-dsh-plugin-package
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1eba6385883650c5fcfd00ce
    test_id: TEST-dsh-plugin-package
    scope: end_to_end
    outcome: passed
    code_snapshot: f265d96c713e2c31842f9db0c4d1412d6ff69063a506e3d5d3ddeefc50b87902
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T17:25:58.514Z'
    finished_at: '2026-12-31T18:45:04.452Z'
    artifact_digest: 9126fca4cedbe5e79b33af96fa39264e28a3bf8b1c68ab1f969f8434a3f4ad04
    contract_hash: 0347ff1107afc921daed4430d6d6ba2dbdc14f3bd03cfd8af4f2527282f736ef
    binding_hash: 179de0fabf68ace9de99364128a4c100a8ec8e02449547a37261078f550c8c10
    fingerprint: db19c56eccb8af7eb0b5f30064da2d7dcb8c8fc802649c76e7c3ad6e982d00cb
    fingerprint_components:
      contract: 0347ff1107afc921daed4430d6d6ba2dbdc14f3bd03cfd8af4f2527282f736ef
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
      - symbol_id: SYM-test-dsh-package-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Reads the manifest and bundle patch of packages/dsh: the patch row, the published files and the supported dsh range. It does not install the package into dsh, so a passing run says nothing about a new dsh release.

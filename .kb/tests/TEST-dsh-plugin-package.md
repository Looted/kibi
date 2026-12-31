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
    receipt_id: PR-903e51b8d1d40ab909744abc
    test_id: TEST-dsh-plugin-package
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: 0347ff1107afc921daed4430d6d6ba2dbdc14f3bd03cfd8af4f2527282f736ef
    binding_hash: 9a42bca394fa39ca77386c366c015eee5fbe94e4393d880987658c54da3011ad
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

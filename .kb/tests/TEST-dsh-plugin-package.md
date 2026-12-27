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
    receipt_id: PR-0a53d64dbad19a8f51c3556c
    test_id: TEST-dsh-plugin-package
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T01:16:02.345Z'
    finished_at: '2026-12-26T02:07:34.273Z'
    artifact_digest: 13959864c888d4bf1fb15e51fcda17e1ecbf8e94b7258d234483aa778c6abfb8
    contract_hash: 0347ff1107afc921daed4430d6d6ba2dbdc14f3bd03cfd8af4f2527282f736ef
    binding_hash: f3171c8748f34d112ccad16418ec98f4ac051b236665661e8cd6491b782018a2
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

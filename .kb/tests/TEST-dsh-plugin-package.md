---
title: dsh package contract
status: passing
priority: must
verification_scope: integration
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
    receipt_id: PR-d69a18babbca54facac7df93
    test_id: TEST-dsh-plugin-package
    scope: integration
    outcome: passed
    code_snapshot: d158ccffa32822588a2d7b13412e89a79eff6d497f08b3f9d6ca95f6ac04793e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:38:36.025Z'
    finished_at: '2026-12-25T02:38:36.178Z'
    artifact_digest: 9a9c4c2581cdfaa83ac385e931173b1f8545bf0574253ca194c3efc53a48e846
    contract_hash: 0347ff1107afc921daed4430d6d6ba2dbdc14f3bd03cfd8af4f2527282f736ef
    binding_hash: 07131b7c699c71a523347e77f3db3041db9a145c647da2ad0c0bc7106f0e82d9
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

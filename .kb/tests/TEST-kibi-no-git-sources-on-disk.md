---
title: Source inventory tests outside Git
status: active
priority: must
tags:
  - vcs
  - branching
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  ref: 'Maintainer, 2026-11-25: "So I think we should print some kind of warning, an advisory to use Git. but we shouldn''t completely block Kibi usage."'
  recorded_at: '2026-11-25T09:17:16.428Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-source-inventory
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-no-git-sources-on-disk
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f404ea536840242ba466372e
    test_id: TEST-kibi-no-git-sources-on-disk
    scope: end_to_end
    outcome: passed
    code_snapshot: da5c2c2ec68eab6d1d1f477560c70643e4bb7ad6b217ef467e67bc68b2516a85
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T18:43:37.854Z'
    finished_at: '2026-12-23T18:44:11.429Z'
    artifact_digest: f87e44b8be06515641365a75a2094a39bac130b52b1ffac5f883b2146fe7133f
    contract_hash: c01b9dd84ddc19dd4018e900d308d66d027a9a908d0e7b0e9499706bd8f0f640
    binding_hash: 9bd32b9bbd2730774f811a233b2fe1ff2da957ce449ba050e5f0693c518bee54
    fingerprint: 103ac79e94358f233f139fe79a120583efb8f6e156895be67a6b0abe4c2efab8
    fingerprint_components:
      contract: c01b9dd84ddc19dd4018e900d308d66d027a9a908d0e7b0e9499706bd8f0f640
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
      - symbol_id: SYM-test-kibi-source-inventory
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that the source inventory lists Git's tracked files in a repository, answers disk outside any repository and keeps Git's failure for a repository Git refuses, and that kbFilesOnDisk lists every .kb file (packages/cli/tests/vcs/source-inventory.test.ts); that no receipt is written outside Git (packages/cli/tests/commands-coverage/pending-receipt-branch.test.ts); and that a hand-written source is compiled by kibi sync without a receipt (packages/cli/tests/consumer/outside-git.test.ts).

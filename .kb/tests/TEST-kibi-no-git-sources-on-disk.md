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
    receipt_id: PR-ab3e83059d6426f7d3758384
    test_id: TEST-kibi-no-git-sources-on-disk
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: c01b9dd84ddc19dd4018e900d308d66d027a9a908d0e7b0e9499706bd8f0f640
    binding_hash: f5170cfc2bba6988845a19ad977035803ec3ed09b1f2747eced6679dbe0a47d5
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

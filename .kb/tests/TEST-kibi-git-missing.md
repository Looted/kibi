---
title: A repository without Git records to its branch and names what it did not check
status: active
priority: must
tags:
  - vcs
  - cli
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-git-missing
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T13:31:33.602Z'
id: TEST-kibi-git-missing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3e38e19768a237b19da35493
    test_id: TEST-kibi-git-missing
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 32220e94d83654dc11d4f16e9e158ec6f15f3c458ef1c2d5b4da246153c9026f
    binding_hash: 503e6708be74ad1b55e8e6be7d77419c7234dd573506cf3931d84661985882eb
    fingerprint: b1f747cb62d98234ca0df03cad737adfc49c27ccf1fbab405eeb50d60a2891be
    fingerprint_components:
      contract: 32220e94d83654dc11d4f16e9e158ec6f15f3c458ef1c2d5b4da246153c9026f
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
      - symbol_id: SYM-test-kibi-git-missing
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the built CLI in repositories with no Git to be found: sync and record keep to the branch store, status and check name each check not run, Git-dependent features and each unknowable state refuse (packages/cli/tests/consumer/git-missing.test.ts). The parsing of .git files and of the index is covered in packages/agent-core/tests/git-repository-files.test.ts and git-index.test.ts.
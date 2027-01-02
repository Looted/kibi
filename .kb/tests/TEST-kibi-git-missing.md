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
    receipt_id: PR-c6fa3d37c9508e5309732f39
    test_id: TEST-kibi-git-missing
    scope: end_to_end
    outcome: passed
    code_snapshot: b13117e1c9656d58f72b093f8767c50fe39cab125a708151a23fc4aec807aaa9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-02T01:32:49.588Z'
    finished_at: '2027-01-02T02:39:35.473Z'
    artifact_digest: 24dcd89ace650cce9ccb97d55f93105f231bd1a9a2feb2f1a1228b7c1cd9355d
    contract_hash: 32220e94d83654dc11d4f16e9e158ec6f15f3c458ef1c2d5b4da246153c9026f
    binding_hash: 42fc4b411413b01759355b53726c08aa034e33c423688ac502f4ab3e540384ed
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
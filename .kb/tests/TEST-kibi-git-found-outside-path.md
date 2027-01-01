---
title: Git missing from PATH is found at an install location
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
    - symbol_id: SYM-test-kibi-git-found-outside-path
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T10:34:25.521Z'
id: TEST-kibi-git-found-outside-path
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9cacbf5fa0bb5fecfe5aa9dd
    test_id: TEST-kibi-git-found-outside-path
    scope: end_to_end
    outcome: passed
    code_snapshot: 2f81625c77aa6b2e494aff1afa6484ec9b2233f7f0dbf53875e23d631b0a580a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:52:13.490Z'
    finished_at: '2027-01-01T13:52:25.963Z'
    artifact_digest: ed842cd1987c4140e065391d9f84ac91577eadcf0057c56db9b2004930859c90
    contract_hash: aa0e60e5caf15433e1099a9054504601945c8c8d09645511ce4d1baad09cb968
    binding_hash: 36636394f12c4efde379867d83e7f4955b0153c7ba18a9d35d11edf9f59ca206
    fingerprint: f6bf04356f4b7c22e64c8838073e00be4339531ba731b12c01be7a227059818c
    fingerprint_components:
      contract: aa0e60e5caf15433e1099a9054504601945c8c8d09645511ce4d1baad09cb968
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
      - symbol_id: SYM-test-kibi-git-found-outside-path
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that a git on PATH is used without any extra run, that a git missing from PATH is looked for only in fixed install locations (on Windows also the Git for Windows registry entry), that only one answering git --version is used (packages/agent-core/tests/git-executable.test.ts), and that the built CLI then works in a repository instead of refusing with GIT_NOT_AVAILABLE (packages/cli/tests/consumer/outside-git.test.ts).
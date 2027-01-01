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
---
Runs the built CLI in repositories with no Git to be found: sync and record keep to the branch store, status and check name each check not run, Git-dependent features and each unknowable state refuse (packages/cli/tests/consumer/git-missing.test.ts). The parsing of .git files and of the index is covered in packages/agent-core/tests/git-repository-files.test.ts and git-index.test.ts.
---
title: Source mutation lock dead-PID reclaim and janitor cleanup tests
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-21T08:29:06.118Z'
id: TEST-source-mutation-lock-dead-holder-reclaim
type: test
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-workspace-mutation-lock-reclaim
      target: default
    - symbol_id: SYM-test-cli-engine-janitor-workspace-sockets
      target: default
  success_policy: all_required_first_attempt
---
Verifies reclaimDeadSourceLockPolicy, findUnfinishedRecoveryJournals, markWorkspaceMutationLockRecoveryRequired, and sweepSourceMutationLock in packages/cli/tests/operations/workspace-mutation-lock.test.ts and packages/cli/tests/prolog/janitor.test.ts. Requested by the maintainer on 2026-12-21.
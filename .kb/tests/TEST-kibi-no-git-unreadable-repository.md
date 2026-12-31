---
title: Unreadable-repository refusal tests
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
  recorded_at: '2026-11-25T09:16:49.284Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-workspace-vcs
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-no-git-unreadable-repository
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e5bdfdb0d251055941fba617
    test_id: TEST-kibi-no-git-unreadable-repository
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 1d106bebcc23b1dfede84330f191bc5200c30cb5640f87051b979c81c37851c6
    binding_hash: 772d0d15c1d95c9c54f82034054e35efe1e43a3de0320b05cebc110d61ffe415
    fingerprint: dea140c13018408a7c2dd5d7f77b434bc1b3c2d106fa36b2816521b99432a6d3
    fingerprint_components:
      contract: 1d106bebcc23b1dfede84330f191bc5200c30cb5640f87051b979c81c37851c6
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
      - symbol_id: SYM-test-kibi-workspace-vcs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that a directory with an empty .git directory is refused with GIT_REPOSITORY_UNREADABLE and gets no store (packages/cli/tests/consumer/outside-git.test.ts), that the workspace probe never answers none where a .git entry exists, with or without Git on PATH, or for a missing directory (packages/cli/tests/vcs/workspace-vcs.test.ts), the refusal's code and message (packages/cli/tests/cli-errors.test.ts), the open-failure envelope keeping the code (packages/cli/tests/cli-protocol-mutation.test.ts, packages/cli/tests/cli-json-command.test.ts) and the MCP session throwing the same coded failure (packages/mcp/tests/server/session-coverage.test.ts).

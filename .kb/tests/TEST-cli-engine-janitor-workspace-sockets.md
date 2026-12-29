---
title: kibi engine janitor workspace socket sweep tests
status: passing
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - cli
  - engine
  - janitor
origin:
  kind: agent
  recorded_at: '2026-11-22T15:54:10.723Z'
id: TEST-cli-engine-janitor-workspace-sockets
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-engine-janitor-workspace-sockets
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-17aa7165786b644b5932f788
    test_id: TEST-cli-engine-janitor-workspace-sockets
    scope: end_to_end
    outcome: passed
    code_snapshot: 96c22ea993af97cc072a0efb9aacf75b143422149cc686d8a1fe876dcb4c8356
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T04:57:08.853Z'
    finished_at: '2026-12-29T05:05:07.497Z'
    artifact_digest: 45d089821a9402b94d4ed077209f00e39c835034e8762fe73ffb4d74930906d3
    contract_hash: 2e55b04670cc0a8e4614434a55aa41c361c61be8e024645d0cc4a12b4a4a875a
    binding_hash: 16fae571a9ec0f9d5bd79413474d5b7472291e16ffb04f610a00e9b92203d841
    fingerprint: a8b525c85769c860ae087776b1e649769e4810c6b2cfeea6b0fd3188132d1aca
    fingerprint_components:
      contract: 2e55b04670cc0a8e4614434a55aa41c361c61be8e024645d0cc4a12b4a4a875a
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
      - symbol_id: SYM-test-cli-engine-janitor-workspace-sockets
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Behavioral test suite in `packages/cli/tests/prolog/janitor.test.ts` verifying that `sweepRuntimeSockets` and `runJanitor` inspect and remove the current workspace dead sockets by default while keeping live sockets and leaving other workspaces untouched unless `--all` is passed (GitHub issue #829, item 3 janitor half).

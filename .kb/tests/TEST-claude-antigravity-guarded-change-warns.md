---
title: The Claude Code and Antigravity hooks warn the agent about a change of the Kibi level or a lowered required_evidence
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-claude-antigravity-guarded-change-warns
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T20:59:58.444Z'
id: TEST-claude-antigravity-guarded-change-warns
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6206c24eda4c8930fc501105
    test_id: TEST-claude-antigravity-guarded-change-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:06:42.106Z'
    finished_at: '2026-12-30T22:43:46.709Z'
    artifact_digest: 4566ada3a5b733c5e2779befbbe86beea6383b41be8bb3325ee34df0ba57dc3a
    contract_hash: c1f3e02d61662083672f1bf158a3624e9cb8811405e1654ed9c1ef8e128b3e41
    binding_hash: 67dca8993fdabc2b234b2bd7dc405cd37f4f47fece432a8b21008fd2c0ed4048
    fingerprint: e14c12b16a2f79b71726d8fd4a2c88e56085c429702f4893d815e19b025ad0f8
    fingerprint_components:
      contract: c1f3e02d61662083672f1bf158a3624e9cb8811405e1654ed9c1ef8e128b3e41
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
      - symbol_id: SYM-test-claude-antigravity-guarded-change-warns
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in the `Kibi level and required evidence` suites of the Claude Code and Antigravity hook tests (and agent-core `level-guard.test.ts` for the shared text). They check that the hook warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it, and that it does not prompt the person, deny the call or stop it.
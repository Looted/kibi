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
    receipt_id: PR-ad25dcabcd23fe1c5524de0f
    test_id: TEST-claude-antigravity-guarded-change-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: c93aac00281ab6c176fa98c80d84bbca01af5a2c0921dec1c6b6637d5f96dca2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T06:21:44.725Z'
    finished_at: '2026-12-20T06:39:27.226Z'
    artifact_digest: 492fcddddf47f39450717510aa08e4dc50fddb687504dee9545708964fa03143
    contract_hash: c1f3e02d61662083672f1bf158a3624e9cb8811405e1654ed9c1ef8e128b3e41
    binding_hash: 6afae5d3e8b328d688448c003ee600ab72dd23a2b63b07c1ee577831ff6ef6ce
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
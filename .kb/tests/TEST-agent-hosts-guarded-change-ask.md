---
title: Each host's hook puts a change of the Kibi level or a lowered required_evidence to the person
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-hosts-guarded-change-ask
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T13:40:12.750Z'
id: TEST-agent-hosts-guarded-change-ask
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-534504e27f23e1798c88d59d
    test_id: TEST-agent-hosts-guarded-change-ask
    scope: end_to_end
    outcome: passed
    code_snapshot: 7b136ee8c1d7cdc12fe1249e62593b356f1cb71360348b222bed836417d75fca
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T16:36:28.383Z'
    finished_at: '2026-12-17T16:59:48.816Z'
    artifact_digest: 4daa88a25244050d86673efe15f1c8b0427592c2e25b9f43c1721690c6542e41
    contract_hash: 7b10951144bf3dbf9b6e7526e42995cd99c0bb79ddfeea8cc6a71e69ca0749d6
    binding_hash: 9c3e5f9eadc1e1e9f9f71b5690df720910f297323ea8abfd66e54d9d846a5392
    fingerprint: 2a648b5f6af382b2c8712c5d888c122f56cd2735014176f97cc5b3a66252ade3
    fingerprint_components:
      contract: 7b10951144bf3dbf9b6e7526e42995cd99c0bb79ddfeea8cc6a71e69ca0749d6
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
      - symbol_id: SYM-test-agent-hosts-guarded-change-ask
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/agent-core/tests/level-guard.test.ts` (which edits change the level or lower a floor, before and after the edit, and the texts), the `Kibi level and required evidence` suites of the Claude Code, Antigravity, Codex, Cursor, ZCode and OpenCode hook tests, and the Vibe `guard.test.mjs` and `hooks.test.mjs`. They check that Claude Code and Antigravity put such an edit or kb_upsert to the person in a permission prompt, that Codex, Cursor and ZCode tell the agent to ask the person first and grant no permission, that OpenCode stops the change once per session, and that the Vibe hook tells the agent after the edit or kb_upsert, once per change.

---
title: Real-workspace 6-host MCP launcher contract tests
status: passing
origin:
  kind: agent
  recorded_at: '2026-12-21T08:00:27.317Z'
id: TEST-host-launchers-real-workspace
type: test
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-host-launchers-real-workspace
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d64b1ff408b423a81702bb4d
    test_id: TEST-host-launchers-real-workspace
    scope: end_to_end
    outcome: passed
    code_snapshot: 86b96a108fb9e4102e3f3728bcde9f3d9e32f2678f671a639147051bf5526b99
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T05:15:05.340Z'
    finished_at: '2026-12-23T05:15:09.334Z'
    artifact_digest: 7b52e09f0ae6f7a3f8dd7f44110c5187bd1aae8264797b84cf75ee5debc28be6
    contract_hash: 8f5c163f125f999d0da40f722b88f9d83f4e14609da070bcb24991c1b0efa39f
    binding_hash: afa40ae4aa185b56894f5d62d6c380676ab4f760a6587630ef89038d3b1e3f23
    fingerprint: bce00f1ea987a5abfdb186c0033eb5b1f0c866a3df4283ad0628a92decf59dfe
    fingerprint_components:
      contract: 8f5c163f125f999d0da40f722b88f9d83f4e14609da070bcb24991c1b0efa39f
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
      - symbol_id: SYM-test-host-launchers-real-workspace
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Verifies all 6 shipped host MCP launchers (antigravity, claude, codex, cursor, vibe, zcode) against the real repository workspace in packages/agent-core/tests/host-launchers-real-workspace.test.ts without synthetic fixtures or silent CI skips. Requested by the maintainer on 2026-12-21 after the @getkibi/mcp rename broke all host launchers unnoticed.
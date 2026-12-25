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
    receipt_id: PR-f76c8a9514fb52f9da321d5c
    test_id: TEST-host-launchers-real-workspace
    scope: end_to_end
    outcome: passed
    code_snapshot: 1f37a82b8a4349ef2eb9e2263b28e65dc2a7dc1e156b7998125d04ef2274b8a2
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T04:59:56.858Z'
    finished_at: '2026-12-25T05:51:05.187Z'
    artifact_digest: f4db2cd01cc1daa0e0b2e74aaed66f1dd9bbf9b368eddb8d963553b7cf9c1126
    contract_hash: 8f5c163f125f999d0da40f722b88f9d83f4e14609da070bcb24991c1b0efa39f
    binding_hash: 14c93cb336d6647fa14db499cd0e149c2737bd48c0f5f4952bd13aea2efc7e6d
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
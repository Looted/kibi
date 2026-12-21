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
    receipt_id: PR-b15e7f7cf851d1dc12cc7d0e
    test_id: TEST-host-launchers-real-workspace
    scope: end_to_end
    outcome: passed
    code_snapshot: a184f08f92d4ba28bf9ffe7ecbd7a5041b7eee58e2b1c266c608a7f41bfab0ef
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T11:38:01.036Z'
    finished_at: '2026-12-21T11:38:04.568Z'
    artifact_digest: 33ca3b526b22044c01d96af403e3c4df3e2c9afda8bf7edb08f2ee06558cfa06
    contract_hash: 8f5c163f125f999d0da40f722b88f9d83f4e14609da070bcb24991c1b0efa39f
    binding_hash: fbf81d6130d17759611ca050a4e454584a551884ece5f2a60b9892d4e6aad27d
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
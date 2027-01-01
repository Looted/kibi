---
title: kb_search rows record what the search returned
status: active
verification_scope: end_to_end
verification_perspective: internal
priority: should
origin:
  kind: agent
  recorded_at: '2027-01-01T10:21:44.335Z'
id: TEST-diagnostic-search-rows
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-diagnostic-search-rows
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-795df23971f59da85dc6d231
    test_id: TEST-diagnostic-search-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: 0aa6dfdf0cb6504fdf7c43956ee8c3e2ee3579547dbc28957823caeb1d1a25c7
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2027-01-01T19:55:38.964Z'
    finished_at: '2027-01-01T19:55:55.227Z'
    artifact_digest: 176219d61461a9fadb66316c07f47460958c947fcb771e72ac650da850cad2f2
    contract_hash: 7d556a3cd915f6cc94c89f9b0f4dc669d4847c2a9c637a3e999174a2ee01e850
    binding_hash: e1805ab674f0f195501fe8d2c55bc85014554b1a0ca6a837b6cd59f825b89083
    fingerprint: 8edda4dffa522780801eec51e5e1bf4a541f05f98344be0bee7150577dc26e14
    fingerprint_components:
      contract: 7d556a3cd915f6cc94c89f9b0f4dc669d4847c2a9c637a3e999174a2ee01e850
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
      - symbol_id: SYM-test-diagnostic-search-rows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `diagnostic kb_search rows (end to end)` in packages/mcp/tests/diagnostic-dir-e2e.test.ts against the built CLI, MCP server and Claude Code hook in a temporary Git checkout.

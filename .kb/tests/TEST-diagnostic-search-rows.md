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
    receipt_id: PR-0a00d79b025bc8387d0687f2
    test_id: TEST-diagnostic-search-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: e24dd19fdabf3901a8fa3295139c46a43835e73855c65d1183d326c7dc72a371
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T12:38:13.113Z'
    finished_at: '2027-01-01T12:38:25.184Z'
    artifact_digest: 6131a2d7ddba0e90975a364f76b29aa92460dca186c7350063d679cf9f54f00c
    contract_hash: 7d556a3cd915f6cc94c89f9b0f4dc669d4847c2a9c637a3e999174a2ee01e850
    binding_hash: 525a5147ca7d198ec9ba777f0f81ade4246fae4899049936edd870430f76bcd3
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

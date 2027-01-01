---
title: 'Consumer test: the question about contradicted code reaches the person'
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T11:20:06.005Z'
verification_scope: end_to_end
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-contradiction-question
      target: default
  success_policy: all_required_first_attempt
id: TEST-contradiction-question-reaches-person
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a4d1eb7b7172da40140de572
    test_id: TEST-contradiction-question-reaches-person
    scope: end_to_end
    outcome: passed
    code_snapshot: cbbb51c723db6cf2392d633fe75ee1ada0ada00490b9a85554ebacb377ea7f2a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T20:33:25.290Z'
    finished_at: '2027-01-01T20:33:59.110Z'
    artifact_digest: eb68d7b5a470152ec91af74b88efb4cdba8c062cfb19ecd002779330263f7288
    contract_hash: e749440b5de9e9a77146cdee6805604e3dc2ec7f3d7ededfc0f265f777b9b40b
    binding_hash: e353049a09d5cc4646c07179f7f3e8aa3a27b056ba5a97d35ce428475ede991c
    fingerprint: 73acfb960490d3ca338de5f26bc6b9fde66a77138b7318223e90141ca94db02e
    fingerprint_components:
      contract: e749440b5de9e9a77146cdee6805604e3dc2ec7f3d7ededfc0f265f777b9b40b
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
      - symbol_id: SYM-test-contradiction-question
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Records a contradicted review with its question through the installed CLI, commits the agent's edit, then reads kibi check, kibi signoff and the Claude Code stop hook.
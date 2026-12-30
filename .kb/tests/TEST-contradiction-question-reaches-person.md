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
    receipt_id: PR-3ccc8a45fed5175213e05ae4
    test_id: TEST-contradiction-question-reaches-person
    scope: end_to_end
    outcome: passed
    code_snapshot: 6b24984074ac1048a2840b500dfa025680503b2408f1bf4c26c3857174be2f18
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T02:10:02.355Z'
    finished_at: '2026-12-30T03:25:57.780Z'
    artifact_digest: e0548b40efbc639bda4c9283de754b77169905b8286bf8cc9573ade5f7626433
    contract_hash: e749440b5de9e9a77146cdee6805604e3dc2ec7f3d7ededfc0f265f777b9b40b
    binding_hash: 3511365e66159286b93e80bfb6ea5e5e12bc9b74c72cc75ea4db6e0bbd1afb77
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
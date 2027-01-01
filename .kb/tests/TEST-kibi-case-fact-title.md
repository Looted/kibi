---
title: A drafted case fact is titled by its case
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-case-fact-title
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2027-01-01T04:07:27.968Z'
id: TEST-kibi-case-fact-title
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-265937278acc6c7c1f8f6fe1
    test_id: TEST-kibi-case-fact-title
    scope: end_to_end
    outcome: passed
    code_snapshot: df5dcbb0e2208d3e0c1a2196b8ea377a02e1a0297098a2f7564ad07385458962
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:20:03.545Z'
    finished_at: '2027-01-01T04:20:18.701Z'
    artifact_digest: 55bf79946a4e76f1fea431fc57e366cc675dbf8c4547b6828fa44eb9c0e6cc83
    contract_hash: 1fe3e2883441cfdc9cadea26bcd44a7e7728bf7710b76e4f2e09df79f466c67b
    binding_hash: 3b3d43242bbad7dcebfe114c62c2306e094c162bd499199a9b4aab4294a36342
    fingerprint: fdd6b698b56e422f8d87c250185bf2a7e66c53622587c759c62f449b92aa97ba
    fingerprint_components:
      contract: 1fe3e2883441cfdc9cadea26bcd44a7e7728bf7710b76e4f2e09df79f466c67b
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
      - symbol_id: SYM-test-kibi-case-fact-title
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Consumer test that reads the repair plan of an uncovered case through kibi coverage and checks the title of the fact it drafts.

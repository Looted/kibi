---
title: "End-to-end: the launch plan starts the project's kibi-mcp"
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/mcp-launch-plan.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-mcp-launch-plan-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:53.578Z'
id: TEST-shared-mcp-launch-plan-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bf95ad970d3fd9f107e7ab85
    test_id: TEST-shared-mcp-launch-plan-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 5adfd40de0969a31fd4d6bdcb2ce0d0a3c8ec2567268dbbf7f2bb0bd767b84d5
    binding_hash: 59723ec5aa6bd25bd1ffda80f184131c60046bdeb4c06adc77769efb568b6499
    fingerprint: 53c96e0b28adb7a4bbb013318065d04c224abba680e4d840d5ad42ba4486f181
    fingerprint_components:
      contract: 5adfd40de0969a31fd4d6bdcb2ce0d0a3c8ec2567268dbbf7f2bb0bd767b84d5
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
      - symbol_id: SYM-test-shared-mcp-launch-plan-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
A Node process resolves the plan through the public entry point and starts exactly what it says in a real checkout; no plan without the manifest or with only an installation outside the project.
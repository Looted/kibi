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
    receipt_id: PR-02914688384171bc29814fee
    test_id: TEST-shared-mcp-launch-plan-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:34:41.891Z'
    finished_at: '2026-12-30T18:06:34.685Z'
    artifact_digest: 1d703c6f8cd08a3165ed09f8fd02c00f37b329f1e3714253e0e364a39324c11f
    contract_hash: 5adfd40de0969a31fd4d6bdcb2ce0d0a3c8ec2567268dbbf7f2bb0bd767b84d5
    binding_hash: 47de40639e570fa8d221b12eec5b06123bd2598a181fe524eb3a2779a08b0f35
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
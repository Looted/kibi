---
title: Offline @getkibi/plugin-local-semantic asset integrity, parity, and 78-schema ontology tests
status: passing
verification_scope: end_to_end
tags:
  - plugins
  - local-semantic
  - offline
origin:
  kind: agent
  recorded_at: '2026-12-21T22:21:08.555Z'
id: TEST-plugin-local-semantic
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-plugin-local-semantic
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0433d1333c11038b6bb41a83
    test_id: TEST-plugin-local-semantic
    scope: end_to_end
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T13:11:54.108Z'
    finished_at: '2026-12-31T13:11:54.832Z'
    artifact_digest: bdde3c97dbcc0eec45e192ad9ca57ebbbfc0d99a08e48ac6185f079911783931
    contract_hash: c6269ffbf57121fdd6f029879f537ee9067c2ac7dd59e6924cbcce4468bfb658
    binding_hash: 90c34e22997c9c764a56e85f4c680da1519fd9604fd7a69d7ddab5cd93a50c14
    fingerprint: aebf3a40805f01a66954956cf9e4ba7a7600c34a0276af0a13b7d8df753e6d0d
    fingerprint_components:
      contract: c6269ffbf57121fdd6f029879f537ee9067c2ac7dd59e6924cbcce4468bfb658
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
      - symbol_id: SYM-test-plugin-local-semantic
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

End-to-end test suite (`packages/plugin-local-semantic/tests/local-semantic.test.ts`) verifying offline asset integrity, Python-to-TypeScript numerical parity, property alignment dimension vetoes, and 78-schema ontology matching.
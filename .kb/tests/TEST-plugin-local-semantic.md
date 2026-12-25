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
    receipt_id: PR-879df58e3af01a98865d29a8
    test_id: TEST-plugin-local-semantic
    scope: end_to_end
    outcome: passed
    code_snapshot: 4e854c4b92d1bfd39c653e2a7a3a831851829a4bf1a90796730adb66ba5611d1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T17:47:13.509Z'
    finished_at: '2026-12-25T17:47:14.170Z'
    artifact_digest: 7c3e49886b16e03697c62adadba85f9e1ec69f0fd18543ed6be5621afdca3408
    contract_hash: c6269ffbf57121fdd6f029879f537ee9067c2ac7dd59e6924cbcce4468bfb658
    binding_hash: f80887c12cb3b2c74aac1c2b821cdf82c4fa923d0da218f0d6a090dbbbaaef36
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
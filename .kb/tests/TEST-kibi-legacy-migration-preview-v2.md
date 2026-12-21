---
id: TEST-kibi-legacy-migration-preview-v2
title: Semantic source separation packed vertical-slice tests
status: passing
created_at: 2026-08-11T00:00:00.000Z
updated_at: 2026-08-11T00:00:00.000Z
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - requirements
  - migration
  - semantics
  - source-binding
  - e2e
links:
  - type: validates
    target: SCEN-kibi-legacy-migration-preview-v2
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
priority: must
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-legacy-migration-plan
      target: default
  success_policy: all_required_first_attempt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-440d8d04fce1f190d4aeefbd
    test_id: TEST-kibi-legacy-migration-preview-v2
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a5b3cd0505fad8b5926b3220eeb04a961aa0b3c356a1f428f98b8d37e76a48
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T22:03:36.371Z'
    finished_at: '2026-12-21T22:31:00.175Z'
    artifact_digest: 1b8b6ba8e09bc44ef020a4053818553e199a6c317b0eedb0489912291b6e9491
    contract_hash: e43e6883dc1d0c5664a2d02112e4fd9ce07d2684f16d7ad49d934b3e69cb77b6
    binding_hash: afe05eaa0279a92c812162c67ea7efa2cf6a9200addf08fc6ea976244c823cfa
    fingerprint: 4fa230ab40e85cd549b170f47eeaeffc86cf4e32e566685a57a2a87370c345a4
    fingerprint_components:
      contract: e43e6883dc1d0c5664a2d02112e4fd9ce07d2684f16d7ad49d934b3e69cb77b6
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
      - symbol_id: SYM-e2e-test-legacy-migration-plan
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---

Exercises semantic-source separation through focused CLI, Core, and MCP contract tests plus a fresh packed installation. It proves that authored prose is persisted and previewed through `semantic_text`, independent `text_ref` evidence is retained, semantic source drift fails closed, CLI and MCP return equivalent plans, and preview calls do not mutate source or KB state.

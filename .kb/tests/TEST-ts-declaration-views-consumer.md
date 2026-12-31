---
title: Links to TypeScript declarations through the CLI
status: passing
tags:
  - symbols
  - typescript
  - traceability
origin:
  kind: agent
  recorded_at: '2026-12-29T16:38:36.005Z'
verification_scope: end_to_end
verification_perspective: consumer
id: TEST-ts-declaration-views-consumer
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-ts-declaration-views-consumer-tests
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-acf3b54c0903db81b19d2225
    test_id: TEST-ts-declaration-views-consumer
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:55:38.805Z'
    finished_at: '2026-12-31T02:31:18.411Z'
    artifact_digest: 98dd25510568625ff610aa963ab652ee5699477f7bf5291645d75bce9be2f853
    contract_hash: a58afe3ebd370d29572db74f25637bdb890b9d163664e9b71b6c48c819fe8774
    binding_hash: 723cf9eefe5b84be3e0d81ad6b8062159ea966617c84d91ab41ba522b206950f
    fingerprint: bfc599ab367004244705e3b1a53b9bfe59614f26304c6e03de3d6991032c1bdd
    fingerprint_components:
      contract: a58afe3ebd370d29572db74f25637bdb890b9d163664e9b71b6c48c819fe8774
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
      - symbol_id: SYM-ts-declaration-views-consumer-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi upsert and sync in a fresh workspace. Links name unexported, nested and unexported-class member declarations and not a private member, a shared name resolves to the exported declaration, and a link on a function with nested helpers is not coarse while one on a class with a public method is.
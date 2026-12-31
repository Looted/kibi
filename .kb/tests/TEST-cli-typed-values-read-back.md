---
title: Numbers and bracketed text written through the CLI read back as written
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-typed-values-read-back
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T01:36:59.806Z'
id: TEST-cli-typed-values-read-back
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c6174fd8c3428e4842d270ef
    test_id: TEST-cli-typed-values-read-back
    scope: end_to_end
    outcome: passed
    code_snapshot: 9a325c7818d908f735a624d867a0375f81e05a09842100964fa5b95415095777
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T12:48:52.037Z'
    finished_at: '2026-12-31T12:48:59.615Z'
    artifact_digest: 8b4bf983466533516008625ad1ed70b61f80aea0f3c604839161f6099f316c33
    contract_hash: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
    binding_hash: 86668619bda2c42ffe20e1220b5f1d9d0db554350933fb6809714d037f6cff40
    fingerprint: dabe867ed4ddcab767ab5c3f976f21760b5858f8fd1ce8dff28808f5292bc782
    fingerprint_components:
      contract: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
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
      - symbol_id: SYM-test-cli-typed-values-read-back
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Writes negative numbers and bracketed text with kb_upsert and reads them back with kb_query, then adds sources holding NaN and an infinity and checks that sync quarantines only those.

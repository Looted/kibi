---
title: Kibi writes timestamps in UTC with a Z, and an edit leaves the ones it does not change
status: passing
verification_scope: end_to_end
text_ref: packages/cli/tests/consumer/yaml-rewrite.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-22T21:09:52.544Z'
id: TEST-yaml-rewrite-utc-timestamps
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-yaml-rewrite-utc-timestamps
      target: default
    - symbol_id: SYM-test-yaml-upsert-timestamps
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b8e601f71a5606b44b5d96a8
    test_id: TEST-yaml-rewrite-utc-timestamps
    scope: end_to_end
    outcome: passed
    code_snapshot: 4d7f09301664eeb2d7d265711b5cc6ede332d9dc144bbf11b591e67882ccf920
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T07:55:36.298Z'
    finished_at: '2026-12-24T07:55:45.783Z'
    artifact_digest: 4ce417d64613b16887b75e029b74b0a6d9d996239a5bc08ec1488fa01f05a945
    contract_hash: 58d3516196186acde92aebc725115a8226fb1d0fc886b80fea5e5694f1e3ca18
    binding_hash: 72629c28fa71769d05f55dee635bc9b34e1c0b0fdf041624aebcedef6fbe4776
    fingerprint: 54aa8515e3fc62d34f062899f28978750e13327b0e0c589a4b190661bf858b4c
    fingerprint_components:
      contract: 58d3516196186acde92aebc725115a8226fb1d0fc886b80fea5e5694f1e3ca18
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
      - symbol_id: SYM-test-yaml-rewrite-utc-timestamps
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi sync --refresh-symbol-coordinates on a manifest with unquoted UTC, offset and zoneless timestamps and reads the rewritten file. Separately, edits a fact's title, a key beside its origin's recorded_at and a symbol's tags with kibi upsert and reads their timestamps, then sends offset and zoneless timestamps for a new fact and symbol and reads the files and the query result.
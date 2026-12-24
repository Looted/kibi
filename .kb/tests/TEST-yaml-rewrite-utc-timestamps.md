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
    receipt_id: PR-fad77d55d3290906e95c2723
    test_id: TEST-yaml-rewrite-utc-timestamps
    scope: end_to_end
    outcome: passed
    code_snapshot: c93222f4758d5221fff29e8eb39e4d2abfbc3efb46e44c9f063220829e2ce3b9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T08:25:17.522Z'
    finished_at: '2026-12-24T08:25:34.323Z'
    artifact_digest: 3b8cfe42986b6f59ff447a58455958241d5fd348db9034caaaf0feb6d6d6feb3
    contract_hash: a6555492fbb503e5808b43833f746118a602755589e7def9788468ba31dce5cb
    binding_hash: 3d0d83b1109ea9c0fda644fcffadf20bd544124bad2f3bc53823631a7485812b
    fingerprint: d924361e2c6a441b3dbba0664b5de716d2df523d7ce767eb4fa507b9ddf009e8
    fingerprint_components:
      contract: a6555492fbb503e5808b43833f746118a602755589e7def9788468ba31dce5cb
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
      - symbol_id: SYM-test-yaml-upsert-timestamps
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi sync --refresh-symbol-coordinates on a manifest with unquoted UTC, offset and zoneless timestamps and reads the rewritten file. Separately, edits a fact's title, a key beside its origin's recorded_at and a symbol's tags with kibi upsert and reads their timestamps, then sends offset and zoneless timestamps for a new fact and symbol and reads the files and the query result.
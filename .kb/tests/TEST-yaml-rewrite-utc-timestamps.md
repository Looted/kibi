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
    receipt_id: PR-7f66061bfd1c8a2bd595ec7e
    test_id: TEST-yaml-rewrite-utc-timestamps
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:56:12.173Z'
    finished_at: '2026-12-31T02:30:13.720Z'
    artifact_digest: bbd2c39d31fe5bb47f4463977a8a2f4b8681d56cf10f8e58a0d9325ad41be4a5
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
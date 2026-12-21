---
title: Branch store snapshot duplicate-triple tests
status: active
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - core
  - persistence
  - doctor
  - status
origin:
  kind: agent
  recorded_at: '2026-11-17T09:09:03.553Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-core-snapshot-duplicate-triples
      target: default
  success_policy: all_required_first_attempt
id: TEST-core-snapshot-duplicate-triples
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-674986027dbd73afea8c4ce2
    test_id: TEST-core-snapshot-duplicate-triples
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a5b3cd0505fad8b5926b3220eeb04a961aa0b3c356a1f428f98b8d37e76a48
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T22:03:36.371Z'
    finished_at: '2026-12-21T22:31:00.175Z'
    artifact_digest: 1b8b6ba8e09bc44ef020a4053818553e199a6c317b0eedb0489912291b6e9491
    contract_hash: 29e2c2df91ef38b0cb1b73a62c52d5627640adebab5cb10caade149073b688bf
    binding_hash: bdf485cb85356dc0b56c002e41001c8f22b49273169ac2628ae9e018a2c6778c
    fingerprint: ecb3dc20fb50c3bae7201cf85dfcb70f02ed57d11acdc9706902a01ea6c45f65
    fingerprint_components:
      contract: 29e2c2df91ef38b0cb1b73a62c52d5627640adebab5cb10caade149073b688bf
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
      - symbol_id: SYM-test-core-snapshot-duplicate-triples
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The `kb_persistence` PLUnit suite in `packages/core/tests/kb.plt` holds SWI-Prolog's background rdf_db garbage collector, retracts and re-asserts entities, and checks that a compaction leaves nothing to reclaim when it writes the snapshot (without the pre-snapshot collection 141 garbage triples remain). It then saves a store's snapshot with every triple twice and checks that attaching it keeps each triple once, that the rewritten snapshot reloads clean and that `.kibi-store-repair.json` records the counts, and that a clean store is attached without a record. `scripts/tests/check-store-snapshot.test.ts` runs the proof job's store check on a clean store, a doubled snapshot, a repaired store and an empty directory. The Bun suites check the `branch_store_repaired` notice window and fields, its kb_status notice and text, and the kibi doctor warning.

A false pass would be a store whose snapshot was never doubled; the PLUnit test therefore first asserts that the doubled load holds twice as many triples.
---
title: Compaction keeps audit events test
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:56.444Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-core-compaction-keeps-audit-events
      target: default
  success_policy: all_required_first_attempt
id: TEST-core-compaction-keeps-audit-events
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5ae1249645f7592fe73167eb
    test_id: TEST-core-compaction-keeps-audit-events
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:52.599Z'
    finished_at: '2026-12-30T03:00:57.462Z'
    artifact_digest: 08c643936baedb961b29932a17c278c1817fdfc346046d0f0895f4596c7de782
    contract_hash: 88f01d077d4b6f5f624a9c56b467d3fdafde744c4b5dbd45d8a140b954a4d0f1
    binding_hash: f92eb8595dd74b4dc8935bc84a86a4be15c84b79ab7050dec40d943f668c473e
    fingerprint: fa0aa0d02d7a262706d9d44990610fb53e8fdfc40619711f8bb7986c2728d78e
    fingerprint_components:
      contract: 88f01d077d4b6f5f624a9c56b467d3fdafde744c4b5dbd45d8a140b954a4d0f1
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
      - symbol_id: SYM-test-core-compaction-keeps-audit-events
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Records thousands of audit events in a journaled store, compacts it, reattaches it and checks that every audit triple is still held. A false pass would be a test with too few events to reach a retention bound. Source: REQ-011, the audit history is append-only.
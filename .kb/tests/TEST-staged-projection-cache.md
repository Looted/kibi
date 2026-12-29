---
title: Staged gate projection cache tests
status: passing
priority: must
verification_scope: end_to_end
tags:
  - check
  - staged
  - performance
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-staged-projection-cache
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T16:32:19.684Z'
id: TEST-staged-projection-cache
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0005e083556ec88af638d27a
    test_id: TEST-staged-projection-cache
    scope: end_to_end
    outcome: passed
    code_snapshot: d9ce4e8f1b7a4eb9071be09fc7bb2a21496215925e3ed0c88bca16789219372e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T16:55:41.192Z'
    finished_at: '2026-12-29T16:58:15.628Z'
    artifact_digest: 4fd2d5d164d0075347e2072086a3c95601cc96a5e2f0a08721c02bfdfe91980d
    contract_hash: bef72fb0f9048e35cba8de746232750b7ffcab7cf3c7ccb9390e3ea1e922904f
    binding_hash: 22da79b3b0f06470dbdad32eaf4d2d27f9fa996145f5de2b182a4de652921f96
    fingerprint: 1ed7a877bdff0b5e3804bd7dd363076da8dac11af690fdf41aee32167c510ed7
    fingerprint_components:
      contract: bef72fb0f9048e35cba8de746232750b7ffcab7cf3c7ccb9390e3ea1e922904f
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
      - symbol_id: SYM-test-staged-projection-cache
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Differential tests: a scratch store restored from the projection cache and a delta holds the same triples, indexes and entities as a fresh projection for no change, a changed field, an added entity, a removed entity, relationships added and removed on an unchanged entity, incoming relationships from unchanged entities, a changed type, a truncated or altered snapshot, a malformed manifest and a different cache key; an oversized delta or an unusable snapshot falls back to a full projection.
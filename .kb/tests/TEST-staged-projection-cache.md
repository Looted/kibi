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
    receipt_id: PR-ff7f54fbb2e79716538d6b23
    test_id: TEST-staged-projection-cache
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: bef72fb0f9048e35cba8de746232750b7ffcab7cf3c7ccb9390e3ea1e922904f
    binding_hash: ab56dbaf3c26a645de935db1d1fdf9ab880ab4d18f1d4c7250cbd1661282956f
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
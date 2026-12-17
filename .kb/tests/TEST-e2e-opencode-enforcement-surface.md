---
title: Installed OpenCode plugin enforcement surface
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-opencode-enforcement-surface
      target: default
  success_policy: all_required_first_attempt
id: TEST-e2e-opencode-enforcement-surface
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9c50e1446c5d62f3d59221fb
    test_id: TEST-e2e-opencode-enforcement-surface
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c7fb107db84cea6481f8e1b4bdd34b15ab962dc9f5992a5c9312461db51a92a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-15T04:51:06.721Z'
    finished_at: '2026-12-15T05:05:56.964Z'
    artifact_digest: 7ecf5e669e44bb9a5e48335d39e55e447b68c27f0439132a8ce7fa4bbbf0be1e
    contract_hash: 2c49920c3049bc329f54700c30024b15fe7aadc2b052830377ee28bdb1e8f779
    binding_hash: 81519de8547caa1cdaa7fd5d00b85dbecdd77c9ef3f0ec4d6e455e79cb91de79
    fingerprint: 79de88a44b9c8a9d38748e5ee0d6bdb8619a2a157813bb6c700ff73286f262fb
    fingerprint_components:
      contract: 2c49920c3049bc329f54700c30024b15fe7aadc2b052830377ee28bdb1e8f779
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
      - symbol_id: SYM-e2e-test-opencode-enforcement-surface
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 6): "Ok"'
  recorded_at: '2026-10-04T01:17:15.284Z'
---

Packed end-to-end regression for installed opencode plugin enforcement surface.

## Context
This was one of the 14 packed tests that raised proof coverage from 66/104 to 93/101. It runs against the installed OpenCode tarball, because enforcement behavior only matters as users install it. Source: PR 262.

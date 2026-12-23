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
    receipt_id: PR-0852cdfa259acb2cdb30c578
    test_id: TEST-e2e-opencode-enforcement-surface
    scope: end_to_end
    outcome: passed
    code_snapshot: 02a601fd88219a1facaf48ef2340b38f3bf4ac882074b9aef561eefb3ee7b480
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T08:00:58.249Z'
    finished_at: '2026-12-21T08:04:39.533Z'
    artifact_digest: 1d8c5a4953237dac78a9d104e20360cc6bae6abee1f670206a032d51f4cf8424
    contract_hash: 2c49920c3049bc329f54700c30024b15fe7aadc2b052830377ee28bdb1e8f779
    binding_hash: 79bbde9998b35ae3a3da0dad1256992c69b8306bca642729cdd0417e211e6327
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

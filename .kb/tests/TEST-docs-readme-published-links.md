---
title: README and landing page follow the published documentation catalog
status: passing
tags:
  - docs
  - readme
  - llms
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-docs-readme-published-links
      target: default
  success_policy: all_required_first_attempt
id: TEST-docs-readme-published-links
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-215d9a44dc513a7625971102
    test_id: TEST-docs-readme-published-links
    scope: end_to_end
    outcome: passed
    code_snapshot: d1d9e415ea50bf2a8be10bc9b9fe86c5bb8bb3e9b74377563af23a64ac73d309
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-15T18:44:08.948Z'
    finished_at: '2026-12-15T19:03:10.160Z'
    artifact_digest: 1f25b314dbe17aba60a3d19174805712db88be48abc148cd067d972565a522da
    contract_hash: 2cddacf1901ddd737cf4e6c873d3c381bf1e2cb8c96b1f170afcc83f3a201f2f
    binding_hash: ce01046c2480e1ed464b026ebfe7a5a6d19c2afc9f39c0c84551c2a6d4319ff4
    fingerprint: 5908e8dc8c8404e4b1c81506cd15e3d728d59bfab103cc1227cc2a1d0d8fd291
    fingerprint_components:
      contract: 2cddacf1901ddd737cf4e6c873d3c381bf1e2cb8c96b1f170afcc83f3a201f2f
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
      - symbol_id: SYM-docs-readme-published-links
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

## Context
The doc catalog is the only map from a source file to a published page. This test fails if the README links a catalog source directly, or if a published URL isn't in the catalog. Source: PR 297.

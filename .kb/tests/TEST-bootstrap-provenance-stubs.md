---
title: Bootstrap provenance stub tests
status: passing
tags:
  - bootstrap
  - provenance-stubs
  - search
priority: must
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-09: onboarding evaluation round 9 finding K18'
  recorded_at: '2026-10-09T07:21:39.749Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-provenance-stubs
      target: default
    - symbol_id: SYM-test-search-provenance-stubs
      target: default
  success_policy: all_required_first_attempt
id: TEST-bootstrap-provenance-stubs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5c27c46c5e8cc595a370e732
    test_id: TEST-bootstrap-provenance-stubs
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 9f9dd2c314a8deb6fc2e5d1c4ebe39e4cc57e44ffe5d17040af66f6e8c09a7c9
    binding_hash: 477490685cc3b6a799d9b72c1e3e6bb0079c559390655eb21aef607d29ffe558
    fingerprint: b8db6ba306b1225219ce8528bbb31841b73c01c8de769765a76ebb5c056bb840
    fingerprint_components:
      contract: 9f9dd2c314a8deb6fc2e5d1c4ebe39e4cc57e44ffe5d17040af66f6e8c09a7c9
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
      - symbol_id: SYM-test-bootstrap-provenance-stubs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-search-provenance-stubs
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the bootstrap provenance stub suite, which plans provider candidates with and without a claim and checks the meta fact kind, the bootstrap:provenance-stub tag, the selection lane, the over_limit accounting and the plan summary, and the search provenance stub suite, which checks that a stub sorts last in intent and legacy ranking, is dropped under the default threshold and never appears in the answer layer notes. The Prolog discovery_provenance_stubs unit checks that find_gaps and type coverage skip the stub.
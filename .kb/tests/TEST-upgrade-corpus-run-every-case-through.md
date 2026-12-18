---
title: The upgrade corpus runs through the installed hook and doctor
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-18T16:04:37.253Z'
id: TEST-upgrade-corpus-run-every-case-through
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-upgrade-corpus-run-every-case-through
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e03ce5fa9e0b8140656398a1
    test_id: TEST-upgrade-corpus-run-every-case-through
    scope: end_to_end
    outcome: passed
    code_snapshot: 1fd232e01b62de75407cc9521500c6bc9bde7dec4f4b38870be05424ec3319df
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T20:17:36.827Z'
    finished_at: '2026-12-18T20:28:46.326Z'
    artifact_digest: 2f3b1b3d9e01b9969e920a1ee76ccdbb8849257a0b1c0dbb8181501e98d9e75d
    contract_hash: d91734e768fcb35348d1b1611ef61033e5813bf9f68df19a261f717691014d3f
    binding_hash: 038a100793cc2c0e5020c33bc91c9719c762e4e080bc13809e8446297ed3863f
    fingerprint: 347efb6ce36e118f05396971bbf7989300b8843b335ada6b313539f89706e272
    fingerprint_components:
      contract: d91734e768fcb35348d1b1611ef61033e5813bf9f68df19a261f717691014d3f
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
      - symbol_id: SYM-test-upgrade-corpus-run-every-case-through
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the upgrade corpus test against the built CLI with its pre-commit hook, the install-matrix helper and the install-layout script tests; CI repeats the corpus for each package manager and layout in ci-install-matrix.

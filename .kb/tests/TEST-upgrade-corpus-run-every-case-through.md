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
    receipt_id: PR-b07d772dfdcfe3a5635d2867
    test_id: TEST-upgrade-corpus-run-every-case-through
    scope: end_to_end
    outcome: passed
    code_snapshot: 5db63c6f1ca58179268f495a7e4654d9c36061ac13e8d04997afdabe45fd293e
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T07:19:20.983Z'
    finished_at: '2026-12-20T07:19:56.052Z'
    artifact_digest: aefbcedf475f3f7cb914fc9ada8027cecbd2802e16d633bc630cb24359e3b957
    contract_hash: d91734e768fcb35348d1b1611ef61033e5813bf9f68df19a261f717691014d3f
    binding_hash: 00b911a66e6c1ca640eec91838e7f3c95064b6df2976539fad9ed989cde8568f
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

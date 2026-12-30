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
    receipt_id: PR-a749e8eaea9f51ab0cf3455a
    test_id: TEST-upgrade-corpus-run-every-case-through
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: d91734e768fcb35348d1b1611ef61033e5813bf9f68df19a261f717691014d3f
    binding_hash: de2dd05ea7a73627bdd43ce62205db57735e470c21af1698a5e1542f27309012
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

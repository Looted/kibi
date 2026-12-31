---
title: Bootstrap claim naming tests
status: passing
priority: must
tags:
  - bootstrap
  - modeling
  - naming
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-bootstrap-subject-key-shape
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T19:01:52.734Z'
id: TEST-bootstrap-subject-key-shape
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fc8ae14eea04414013c4723b
    test_id: TEST-bootstrap-subject-key-shape
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 32ccb5ee476ceb6380ab6e48ede8392fa2093c4f538703ceb5296ee6b9065619
    binding_hash: 01be90153511029e66090c0d27be986524dd527c54b8b9e5a7c4b1eef64a914c
    fingerprint: aebaad4360205df0c8be9801fc43a39fa48417b3b9c87082f05bc8e643a6fcdc
    fingerprint_components:
      contract: 32ccb5ee476ceb6380ab6e48ede8392fa2093c4f538703ceb5296ee6b9065619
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
      - symbol_id: SYM-test-bootstrap-subject-key-shape
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `packages/cli/tests/operations/bootstrap-subject-key-shape.test.ts`, which resolves claim names with and without a declared component, plans intent claims from a declared source, and checks the planned names, the diagnostic for a component-less claim, and the carried rationale.

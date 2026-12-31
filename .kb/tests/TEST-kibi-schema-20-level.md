---
title: 'Schema 20: the upgrade keeps the Kibi level and its notes say how to choose remember'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-schema-20-level
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:48:25.235Z'
id: TEST-kibi-schema-20-level
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-64ffcca16529064313a6f944
    test_id: TEST-kibi-schema-20-level
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:26.805Z'
    finished_at: '2026-12-31T11:00:16.912Z'
    artifact_digest: fc67b8bc29ef5cb048cb3a25b39a8fb0ff52c9e9d5d35fa5b9d325cbc4ef60a9
    contract_hash: 503a78dfbb1323bc2ee95b58aaf1085459dcf705f8db2b804eff6a61e24e92b5
    binding_hash: 6036a8f4095bd571d503b0958dfb051070c00352170e90919e30255a548bbe8a
    fingerprint: 1150e164b079c603e30cfd5ce0ec46b45afa13b2045e54493439a916cea0a109
    fingerprint_components:
      contract: 503a78dfbb1323bc2ee95b58aaf1085459dcf705f8db2b804eff6a61e24e92b5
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
      - symbol_id: SYM-test-kibi-schema-20-level
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/kibi-levels/schema-20.test.ts`. It checks that schema 20 is the latest, that a project setting no level stays at test and the note says how to choose remember in the dry run and the upgrade, and that a project that sets a level keeps it with nothing written.

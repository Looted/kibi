---
title: Installed Kibi names the C, C++ and C# unions, aliases, out-of-line definitions, enums and operators that have no symbol record
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/cfamily-source-analysis.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-cfamily-declarations
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-26T07:33:10.644Z'
id: TEST-cfamily-declarations-installed
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-19c8b8a5a67eb9dbccff17b3
    test_id: TEST-cfamily-declarations-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: 5b9a6d7d038406139c4c06a0b239316c52b001f2c653d38b660acaad28df0d38
    binding_hash: d9df550bcb202f9142407101e16d3ef9649f44b894489120a469d9a120ea2799
    fingerprint: 6ded644e022212fb942f4c41f25bdc47f090269d9646274550665ace72676d62
    fingerprint_components:
      contract: 5b9a6d7d038406139c4c06a0b239316c52b001f2c653d38b660acaad28df0d38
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
      - symbol_id: SYM-e2e-cfamily-declarations
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

The unit test reads each form through the analyzer. This one installs the packed packages and runs the staged check, so it shows that a person committing these declarations is asked to record them.
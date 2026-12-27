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
    receipt_id: PR-fb34a95313fc7881c4d6cf83
    test_id: TEST-cfamily-declarations-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: e7f51114484561f340f0a10fb381305e16dc2bde2c5d5da13fba1474a7b7b176
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-27T18:51:11.467Z'
    finished_at: '2026-12-27T19:24:20.437Z'
    artifact_digest: b77bc03cb77f485cc14515291a55d81d733a82a64f8e4a5d8c09f5a1fcbb1f4b
    contract_hash: 5b9a6d7d038406139c4c06a0b239316c52b001f2c653d38b660acaad28df0d38
    binding_hash: 17a2019df7a8805bbcb680c8c4237990f958debc6d4726bd828a695be6f72e9f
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
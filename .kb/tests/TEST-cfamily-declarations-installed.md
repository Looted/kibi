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
    receipt_id: PR-fb3bfd42bedff0a57de44cd3
    test_id: TEST-cfamily-declarations-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 8442a441b41f95e867780bf8a665f0428da8c466f3b5e9e73442c523bee6b0a2
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T22:10:51.880Z'
    finished_at: '2026-12-27T22:13:44.946Z'
    artifact_digest: 718e3488835c5b3ac380eef9a1087bd3712d9155b6a01fd0ed4aa780f76477eb
    contract_hash: 5b9a6d7d038406139c4c06a0b239316c52b001f2c653d38b660acaad28df0d38
    binding_hash: 38c5a6a74127cc013dc9e0d5891be63dee74de0df3a848b6826b4680cb174fa7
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
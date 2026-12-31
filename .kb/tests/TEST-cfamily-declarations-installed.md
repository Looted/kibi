---
title: Installed Kibi names the C, C++, C# and Objective-C unions, aliases, out-of-line definitions, enums and operators that have no symbol record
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
    receipt_id: PR-c634463f96affda0acc65146
    test_id: TEST-cfamily-declarations-installed
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: 5b9a6d7d038406139c4c06a0b239316c52b001f2c653d38b660acaad28df0d38
    binding_hash: 455c7d2ae4f50770450c44606e6902852aeff967b53db19406b7bb2f18848d70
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
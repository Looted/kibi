---
title: 'A file that #if blocks cut apart is read once per branch, and one declaration written in several branches is one symbol with a clause for each'
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-conditional-passes-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-26T08:19:16.744Z'
id: TEST-cfamily-conditional-passes
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9aa288212e6c7466f79dcc69
    test_id: TEST-cfamily-conditional-passes
    scope: unit
    outcome: passed
    code_snapshot: 8442a441b41f95e867780bf8a665f0428da8c466f3b5e9e73442c523bee6b0a2
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T22:10:51.880Z'
    finished_at: '2026-12-27T22:13:44.946Z'
    artifact_digest: 718e3488835c5b3ac380eef9a1087bd3712d9155b6a01fd0ed4aa780f76477eb
    contract_hash: b9e8c49a3e6cd9aa6100823028f515c4cb37c1b2dad6da37631fbf3193328c67
    binding_hash: 013dc1dcc84d4e48fa162092952aed6e790e3c06018c3161c3fd706e33411051
    fingerprint: 825206c943418cb083bb06c591253968ddc5dcb722b2470de87e5ed9a1344c6f
    fingerprint_components:
      contract: b9e8c49a3e6cd9aa6100823028f515c4cb37c1b2dad6da37631fbf3193328c67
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
      - symbol_id: SYM-cfamily-conditional-passes-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

About one C and C++ file in five was refused because conditional directives cut its syntax apart. The test reads such files branch by branch and checks the locators, clause ranges and findings, and that a file no pass can read is still refused. No condition is evaluated.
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
    receipt_id: PR-f80a4ec9a67b53f81dfd0efc
    test_id: TEST-cfamily-conditional-passes
    scope: unit
    outcome: passed
    code_snapshot: ba5d32f7d5ba455a0f9e76a5ea23464b7e7e994535d63984b15c00fda99bd11c
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T12:05:19.265Z'
    finished_at: '2026-12-27T12:07:05.987Z'
    artifact_digest: 32396779fc970850cd280b426faeb984ba6db97ff0787d0d6e9c365bef3d4714
    contract_hash: b9e8c49a3e6cd9aa6100823028f515c4cb37c1b2dad6da37631fbf3193328c67
    binding_hash: fbbd5105d35d00f48360e4b4d4c6b4cab0540073a7ec9215077cce1583381f29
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
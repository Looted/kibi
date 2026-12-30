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
    receipt_id: PR-3dc3d8a0f9b2c779c7dfd3fa
    test_id: TEST-cfamily-conditional-passes
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:36.196Z'
    finished_at: '2026-12-30T04:59:35.485Z'
    artifact_digest: b943924f4c374d434723716389f26b112c5ccee8922a09da65f2879c18b89854
    contract_hash: b9e8c49a3e6cd9aa6100823028f515c4cb37c1b2dad6da37631fbf3193328c67
    binding_hash: b18815635756ad21e533b703803370eaf1ad394f56fbf13e4205bfbaa998b1b8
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
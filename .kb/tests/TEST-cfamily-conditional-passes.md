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
    receipt_id: PR-9bd1ea2a9cd48e95ec523720
    test_id: TEST-cfamily-conditional-passes
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: b9e8c49a3e6cd9aa6100823028f515c4cb37c1b2dad6da37631fbf3193328c67
    binding_hash: 58b7245e22541702ef16586cc0d663a9e6ffa7bf98dac76b937b00a0e2509ce8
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
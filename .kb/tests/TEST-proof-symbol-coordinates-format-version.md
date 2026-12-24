---
title: The symbol coordinates format version shall be 2, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-symbol-coordinates-format-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-SYMBOL_COORDINATES_FORMAT_VERSION
  proves:
    - CLAIM-EEBE9761ABA24406
origin:
  kind: agent
  recorded_at: '2026-10-28T11:13:51.025Z'
id: TEST-proof-symbol-coordinates-format-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-c03cfd5106f9ac2baea8a4e6
    test_id: TEST-proof-symbol-coordinates-format-version
    scope: unit
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: ac27d7fb5c8d3ea8e3c11d1b73a7d042530db90bd235763be341329014b60be0
    binding_hash: 7a11543504eaba4f6acc42713dfc61cd48838bb34320c4dfa89ede9c93b88121
    fingerprint: 8323792b66144bd64bcf632015774d0710ebe4a74f80ac769859a5045d1f62a7
    fingerprint_components:
      contract: ac27d7fb5c8d3ea8e3c11d1b73a7d042530db90bd235763be341329014b60be0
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
      - symbol_id: SYM-proof-symbol-coordinates-format-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-symbol-coordinates-format-version
      variable: format_version
      value_type: int
      assumptions:
        - operator: eq
          value: 2
      claim:
        operator: eq
        value: 2
    certificate_digest: 3dacec2e2cee105b80f55e85557c42486e5bc6f481278c1dc05655014b18d2a6
    claim_bindings:
      - claim_key: CLAIM-EEBE9761ABA24406
        requirement_id: REQ-generated-coordinate-settings
        fact_id: FACT-symbol-coordinates-format-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 2
          value_type: int
          variable: format_version
---
Proves that the symbol coordinates format version shall be 2, against the code Kibi reads at ingest.
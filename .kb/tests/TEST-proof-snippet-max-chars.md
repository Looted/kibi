---
title: An edit snippet shall hold at most 1200 characters, by an arithmetic proof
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
    - symbol_id: SYM-proof-snippet-max-chars
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-claude-MAX_SNIPPET_CHARS
  proves:
    - CLAIM-FCC5400A046BAB07
origin:
  kind: agent
  recorded_at: '2026-10-29T16:30:17.775Z'
id: TEST-proof-snippet-max-chars
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a9348c0c3fae8ccbfbd77d45
    test_id: TEST-proof-snippet-max-chars
    scope: unit
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: e65db52689cd3f6daf98a05f61360339762db337efa936f5e6a50cb4fb4f2f23
    binding_hash: f8631f75d6979bcfd1a83fa1dae1709583124fa772d97966c84bdfc6fa3ac6cc
    fingerprint: 4b8690b8b949fd51e1a19caa20efc6e0285e3611cb877a1975930dd6f4ea2f5d
    fingerprint_components:
      contract: e65db52689cd3f6daf98a05f61360339762db337efa936f5e6a50cb4fb4f2f23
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
      - symbol_id: SYM-proof-snippet-max-chars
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
      test_id: TEST-proof-snippet-max-chars
      variable: max_snippet_chars
      value_type: int
      assumptions:
        - operator: eq
          value: 1200
      claim:
        operator: eq
        value: 1200
    certificate_digest: b9df1a750f8dd8dfeeefa755555d2667822d7eac21ced667b32e075ae579e41b
    claim_bindings:
      - claim_key: CLAIM-FCC5400A046BAB07
        requirement_id: REQ-agent-core-hook-limits
        fact_id: FACT-snippet-max-chars
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1200
          value_type: int
          variable: max_snippet_chars
---
Proves that an edit snippet shall hold at most 1200 characters, against the code Kibi reads at ingest.
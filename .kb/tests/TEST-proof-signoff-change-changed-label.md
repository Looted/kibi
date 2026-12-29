---
title: The signoff label of a changed change shall be Changed, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-signoff-change-changed-label
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-change-labels
    export: SIGNOFF_CHANGE_LABELS.changed
  proves:
    - CLAIM-0FCFE3224FE26F61
origin:
  kind: agent
  recorded_at: '2026-10-28T22:24:33.285Z'
id: TEST-proof-signoff-change-changed-label
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bd3cc17b18155a6495f79b33
    test_id: TEST-proof-signoff-change-changed-label
    scope: unit
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:39:53.557Z'
    finished_at: '2026-12-29T18:31:42.167Z'
    artifact_digest: a685246170d2dec75791a870472abe08668aa300937c5c3d8a92b3698d86f7de
    contract_hash: 0e9c08d9579fcf54ac4484ee12c8be61229dd242b33c5bdcd6df44db5f05e6b2
    binding_hash: bb8278625074fbe3cc301f884a7aaecb5a0a5f8ab11584b06534b282a1981323
    fingerprint: 0c4068e508b472c9404396ef58426f22f04d2cb2d3e89fd33d0e6caeae3c12d1
    fingerprint_components:
      contract: 0e9c08d9579fcf54ac4484ee12c8be61229dd242b33c5bdcd6df44db5f05e6b2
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
      - symbol_id: SYM-proof-signoff-change-changed-label
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-signoff-change-changed-label
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-change-labels
        type: string
        value: Changed
    certificate_digest: 954abfd1a95d538daa9842cc75a27d4460ddc0939bb6271e657a4a5e1b92ab2a
    claim_bindings:
      - claim_key: CLAIM-0FCFE3224FE26F61
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-change-changed-label
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: Changed
---
Proves that the signoff label of a changed change shall be Changed, against the code Kibi reads at ingest.
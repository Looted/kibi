---
title: The signoff label of the evidence gate shall be end-to-end evidence not current, by a regex proof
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
    - symbol_id: SYM-proof-signoff-gate-evidence-label
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-gate-labels
    export: SIGNOFF_GATE_LABELS.evidence
  proves:
    - CLAIM-50B54C8A85A31CE3
origin:
  kind: agent
  recorded_at: '2026-10-28T22:23:36.554Z'
id: TEST-proof-signoff-gate-evidence-label
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a5b3cd4c0cdaf883bedb087e
    test_id: TEST-proof-signoff-gate-evidence-label
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 629232f9b50e24285d05932d8144c83c448efd788b99ad4d119321ae0b3b92e0
    binding_hash: 2f0953df0b9041160b6248195296e4fd5b4f1342ee28f8c1c8fbbab997e8edc2
    fingerprint: 6f8c71649e3d5e7affa2a8ebda139a0e3fdfa84e9b5a933d07be6b3c0cb311ee
    fingerprint_components:
      contract: 629232f9b50e24285d05932d8144c83c448efd788b99ad4d119321ae0b3b92e0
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
      - symbol_id: SYM-proof-signoff-gate-evidence-label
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
      test_id: TEST-proof-signoff-gate-evidence-label
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-gate-labels
        type: string
        value: end-to-end evidence not current
    certificate_digest: 432dc76743a773dfe23d2026f3867dc0623156a1e1e00d4c5ca00b4390d75c85
    claim_bindings:
      - claim_key: CLAIM-50B54C8A85A31CE3
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-gate-evidence-label
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: end-to-end evidence not current
---
Proves that the signoff label of the evidence gate shall be end-to-end evidence not current, against the code Kibi reads at ingest.
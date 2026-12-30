---
title: The Kibi tree view id shall be kibi-knowledge-base, by a regex proof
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
    - symbol_id: SYM-proof-vscode-view-id
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-KIBI-VIEW-ID
  proves:
    - CLAIM-6982FAB41ED5CC2D
origin:
  kind: agent
  recorded_at: '2026-10-29T17:07:03.072Z'
id: TEST-proof-vscode-view-id
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f91e781d4f8aede9f549378f
    test_id: TEST-proof-vscode-view-id
    scope: unit
    outcome: passed
    code_snapshot: fc4cb69a4101f572b605bdcb1351522b1a52e9b2cfbff5fa6620df974f6584fa
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T17:35:01.592Z'
    finished_at: '2026-12-30T18:13:51.784Z'
    artifact_digest: 45083b732642e093a95484dc6b9a066aefa67c066ae0e45e7781df7617de3564
    contract_hash: d801cde86e6ec766fa460ec6c3b63b3613caa8ce586ae4b094094b2a9e332418
    binding_hash: f8c41109cc7f4e0ef98c2edc226191df46219f8e98858df8279528d1edc2896e
    fingerprint: 7d059d3fff881a7b05b6d4bccd8014d72c7efea1de74dc72c6ff5b045d673b44
    fingerprint_components:
      contract: d801cde86e6ec766fa460ec6c3b63b3613caa8ce586ae4b094094b2a9e332418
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
      - symbol_id: SYM-proof-vscode-view-id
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
      test_id: TEST-proof-vscode-view-id
      pattern:
        symbol_id: SYM-KIBI-VIEW-ID
        type: string
        value: kibi-knowledge-base
    certificate_digest: c15ac9c473ff2766e4d7e322ac8f1e37664d56f9eb34b6a5227bcc6561d480f8
    claim_bindings:
      - claim_key: CLAIM-6982FAB41ED5CC2D
        requirement_id: REQ-vscode-extension-ids
        fact_id: FACT-vscode-view-id
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi-knowledge-base
---
Proves that the Kibi tree view id shall be kibi-knowledge-base, against the code Kibi reads at ingest.
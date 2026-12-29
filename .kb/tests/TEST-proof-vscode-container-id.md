---
title: The Kibi sidebar container id shall be kibi-sidebar, by a regex proof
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
    - symbol_id: SYM-proof-vscode-container-id
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-KIBI-CONTAINER-ID
  proves:
    - CLAIM-2DBB602BF36E069A
origin:
  kind: agent
  recorded_at: '2026-10-29T17:06:35.292Z'
id: TEST-proof-vscode-container-id
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-75808de8c8f69375bcc85aae
    test_id: TEST-proof-vscode-container-id
    scope: unit
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: 0fd9733b30adfd5f54ffc7ce9fd1d2eb30f1abb1cbba2ed552dee0819642b6ea
    binding_hash: 31a8155a3ded42cd1eef3ec571a88f8c5dff381cc744c1cbe0c554b903d062f1
    fingerprint: 7f9c8785a382af6b02a8b0c6605a90dfb4d87b8d927cc023e275fb4362ceeaf6
    fingerprint_components:
      contract: 0fd9733b30adfd5f54ffc7ce9fd1d2eb30f1abb1cbba2ed552dee0819642b6ea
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
      - symbol_id: SYM-proof-vscode-container-id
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
      test_id: TEST-proof-vscode-container-id
      pattern:
        symbol_id: SYM-KIBI-CONTAINER-ID
        type: string
        value: kibi-sidebar
    certificate_digest: 7a2a4731651734156ed3432c02a3c6e11ee14c24c35f751961330e11bd29bdfe
    claim_bindings:
      - claim_key: CLAIM-2DBB602BF36E069A
        requirement_id: REQ-vscode-extension-ids
        fact_id: FACT-vscode-container-id
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi-sidebar
---
Proves that the Kibi sidebar container id shall be kibi-sidebar, against the code Kibi reads at ingest.
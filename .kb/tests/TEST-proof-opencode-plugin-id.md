---
title: The OpenCode plugin id shall be kibi-opencode, by a regex proof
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
    - symbol_id: SYM-proof-opencode-plugin-id
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-const-kibi-opencode-plugin-id
  proves:
    - CLAIM-E677C39A65904A11
origin:
  kind: agent
  recorded_at: '2026-10-29T17:01:59.678Z'
id: TEST-proof-opencode-plugin-id
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2aebd78e8db99cfd85e074fc
    test_id: TEST-proof-opencode-plugin-id
    scope: unit
    outcome: passed
    code_snapshot: ff2a9c38c67974768aebef01942b64526930dff1f1c0e5230722d90aa8e64f95
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-11T17:15:13.121Z'
    finished_at: '2026-12-11T17:18:49.235Z'
    artifact_digest: 70bae642daf01625fbd10374bdd906b86bbb530445dfce9f4e8d084fe5b770f6
    contract_hash: e881a33007ca90a7cb7f0e47848eeca7d02c2bef0ac95012160b513a71b8690e
    binding_hash: 8e30a981fd22d2abb4d69489bfdd5acf02b7a0fa6c56de64c0fce4c5cea07cf1
    fingerprint: e3aa984b62bf37c9e90dba6a58c9e57958eb0685e6293637faaef6d9a4b6c12a
    fingerprint_components:
      contract: e881a33007ca90a7cb7f0e47848eeca7d02c2bef0ac95012160b513a71b8690e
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
      - symbol_id: SYM-proof-opencode-plugin-id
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
      test_id: TEST-proof-opencode-plugin-id
      pattern:
        symbol_id: SYM-const-kibi-opencode-plugin-id
        type: string
        value: kibi-opencode
    certificate_digest: 355cdad45b4afe61e3a85b20738afc4e5b5caa580cef670067f665d3b289bd5d
    claim_bindings:
      - claim_key: CLAIM-E677C39A65904A11
        requirement_id: REQ-opencode-plugin-ids
        fact_id: FACT-opencode-plugin-id
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi-opencode
---
Proves that the OpenCode plugin id shall be kibi-opencode, against the code Kibi reads at ingest.
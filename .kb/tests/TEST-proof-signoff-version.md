---
title: The Kibi signoff version shall be kibi.signoff.v1, by a regex proof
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
    - symbol_id: SYM-proof-signoff-version
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-version
  proves:
    - CLAIM-D7B7229A0D10B31B
origin:
  kind: agent
  recorded_at: '2026-10-28T17:53:19.448Z'
id: TEST-proof-signoff-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-0f80d58480329d0b7e4c7843
    test_id: TEST-proof-signoff-version
    scope: unit
    outcome: passed
    code_snapshot: f824a906afb4f6da1c96766eaa652aada7cb4513e138317a4a1873187e189e53
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-20T01:16:21.179Z'
    finished_at: '2026-12-20T02:01:50.894Z'
    artifact_digest: 8301ca608e170cb0a7e459cc4c0bb46703cad6a7919a1006255881a211fd70ee
    contract_hash: b741bea909c1a6c31755732dfcb571e0cc89d53dd5606f118bf851e8d55e956f
    binding_hash: 3128ae6b24359f933741822745d8f84c3076da318a835426306ad16c45538c62
    fingerprint: d304881d77aa33ee292f9bbb3e720769f876d3b4a29a5fb42ebb84e1a99853f1
    fingerprint_components:
      contract: b741bea909c1a6c31755732dfcb571e0cc89d53dd5606f118bf851e8d55e956f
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
      - symbol_id: SYM-proof-signoff-version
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
      test_id: TEST-proof-signoff-version
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-version
        type: string
        value: kibi.signoff.v1
    certificate_digest: 75f2529d2cd71b9f9e8e1438251f902c24d98770c752337cbba8cff60ad154b6
    claim_bindings:
      - claim_key: CLAIM-D7B7229A0D10B31B
        requirement_id: REQ-kibi-signoff-version
        fact_id: FACT-signoff-version
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi.signoff.v1
---
Proves that the Kibi signoff version shall be kibi.signoff.v1, against the code Kibi reads at ingest.
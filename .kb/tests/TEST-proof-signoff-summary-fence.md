---
title: The signoff summary fence shall be kibi-signoff, by a regex proof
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
    - symbol_id: SYM-proof-signoff-summary-fence
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-cli-signoff-model-signoff-fences
    export: SIGNOFF_FENCES.summary
  proves:
    - CLAIM-2AAFD8E6DA968351
origin:
  kind: agent
  recorded_at: '2026-10-29T10:46:27.424Z'
id: TEST-proof-signoff-summary-fence
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-63d69d7cccbbb213329475c5
    test_id: TEST-proof-signoff-summary-fence
    scope: unit
    outcome: passed
    code_snapshot: 612f26a0c0479d4450276d9fb9985cc552848027c072bbf7e563844b693ee388
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T01:30:08.275Z'
    finished_at: '2026-12-31T02:35:56.947Z'
    artifact_digest: 6c225ce6efb8b5316a6257f8e62e7bed363d901e2059752649cfc83dae7b04f6
    contract_hash: f245515e09f962ec694fed3a6783e337395901b56865ce08ea3276b6a4a5b907
    binding_hash: 4b91a1032a7f936c57d00d0f20f929c7d94b36bb41bc1f24db2d74dcf49a7b1e
    fingerprint: f29e0a57284ae9c1914c6d7d95f486517e083a5055271537a12eb7dd743d6127
    fingerprint_components:
      contract: f245515e09f962ec694fed3a6783e337395901b56865ce08ea3276b6a4a5b907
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
      - symbol_id: SYM-proof-signoff-summary-fence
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
      test_id: TEST-proof-signoff-summary-fence
      pattern:
        symbol_id: SYM-cli-signoff-model-signoff-fences
        type: string
        value: kibi-signoff
    certificate_digest: 3ffff98e5e5cd363ed1537680ede42568159222382271bef0cbb83914f96d8c9
    claim_bindings:
      - claim_key: CLAIM-2AAFD8E6DA968351
        requirement_id: REQ-kibi-signoff-fences
        fact_id: FACT-signoff-summary-fence
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: kibi-signoff
---
Proves that the signoff summary fence shall be kibi-signoff, against the code Kibi reads at ingest.
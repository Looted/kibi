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
    receipt_id: PR-488ff3bcfd20b8bf7690025d
    test_id: TEST-proof-signoff-summary-fence
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: f245515e09f962ec694fed3a6783e337395901b56865ce08ea3276b6a4a5b907
    binding_hash: 8d75db9bd77359cc8a617c6544a28064c2133c0043ecea0ce616eff0f3ff7de1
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
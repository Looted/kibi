---
title: A requirement marked rejected shall be migrated as retired, by a regex proof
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
    - symbol_id: SYM-proof-legacy-status-rejected
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-suggested-requirement-status
    export: SUGGESTED_REQUIREMENT_STATUS.rejected
  proves:
    - CLAIM-356408991377FEF1
origin:
  kind: agent
  recorded_at: '2026-10-29T10:43:21.006Z'
id: TEST-proof-legacy-status-rejected
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-792eb67572066fabe6c80987
    test_id: TEST-proof-legacy-status-rejected
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: e9b978927eecd5c24d4cebf10f1de58d043ada4c81465d534cf4df3288eea63a
    binding_hash: c84faa0f16c4ac12201d9c2585995b1b7aa9578ea9801bab32cf49f049a5f059
    fingerprint: 1706329061766fc93c589dc02ed291fd2b0e485df61161f40de2a8adddfa51ec
    fingerprint_components:
      contract: e9b978927eecd5c24d4cebf10f1de58d043ada4c81465d534cf4df3288eea63a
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
      - symbol_id: SYM-proof-legacy-status-rejected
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
      test_id: TEST-proof-legacy-status-rejected
      pattern:
        symbol_id: SYM-migration-suggested-requirement-status
        type: string
        value: retired
    certificate_digest: c28ba9619a38d5caf2321a1714393e62d43488186f15906308798b5eb367c5d9
    claim_bindings:
      - claim_key: CLAIM-356408991377FEF1
        requirement_id: REQ-cli-migration-suggested-status
        fact_id: FACT-legacy-status-rejected
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: retired
---
Proves that a requirement marked rejected shall be migrated as retired, against the code Kibi reads at ingest.
---
title: A requirement marked accepted shall be migrated as open, by a regex proof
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
    - symbol_id: SYM-proof-legacy-status-accepted
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-migration-suggested-requirement-status
    export: SUGGESTED_REQUIREMENT_STATUS.accepted
  proves:
    - CLAIM-2A2859E538262E84
origin:
  kind: agent
  recorded_at: '2026-10-29T10:40:21.169Z'
id: TEST-proof-legacy-status-accepted
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-efbd9e9b9f3784b9e2843f4e
    test_id: TEST-proof-legacy-status-accepted
    scope: unit
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: f1e870cf865c3a3691463be1d5223b49402d85a72cf9239bfbda67d0df91799f
    binding_hash: 5ebe12f812515a33900be2f6df3dd994c630f1df4327289940072abb74915c53
    fingerprint: 6c553df101dbe74e33e42f70f688244e1d577352a4aaba55559b7a31467dc127
    fingerprint_components:
      contract: f1e870cf865c3a3691463be1d5223b49402d85a72cf9239bfbda67d0df91799f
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
      - symbol_id: SYM-proof-legacy-status-accepted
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
      test_id: TEST-proof-legacy-status-accepted
      pattern:
        symbol_id: SYM-migration-suggested-requirement-status
        type: string
        value: open
    certificate_digest: fc39353e653a30cccabae26bf74ba32cb071c650c3ca61eeb7603add857efa00
    claim_bindings:
      - claim_key: CLAIM-2A2859E538262E84
        requirement_id: REQ-cli-migration-suggested-status
        fact_id: FACT-legacy-status-accepted
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: open
---
Proves that a requirement marked accepted shall be migrated as open, against the code Kibi reads at ingest.
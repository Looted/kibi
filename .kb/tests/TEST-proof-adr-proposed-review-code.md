---
title: The proposed ADR review code shall be review_adr_proposed, by a regex proof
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
    - symbol_id: SYM-proof-adr-proposed-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-ADR_PROPOSED_REVIEW_CODE
  proves:
    - CLAIM-C3EEAB6C1BBB59F7
origin:
  kind: agent
  recorded_at: '2026-10-28T17:25:45.920Z'
id: TEST-proof-adr-proposed-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-9a099f917193ac52aa31604c
    test_id: TEST-proof-adr-proposed-review-code
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 4e35bbf6a7bf0311bb53f3b5f9c8bd221b3b307286ec9291bc3022c8496386bc
    binding_hash: 6ec7342b75cfb7fa54669ae31602e85158f303cbdec0c7a1d94577bc5c8fbe6f
    fingerprint: 22918f106f623e520f5e315ac6d4e3e219d012616ec432c49abf893858e742f0
    fingerprint_components:
      contract: 4e35bbf6a7bf0311bb53f3b5f9c8bd221b3b307286ec9291bc3022c8496386bc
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
      - symbol_id: SYM-proof-adr-proposed-review-code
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
      test_id: TEST-proof-adr-proposed-review-code
      pattern:
        symbol_id: SYM-schema6-check-actions-ADR_PROPOSED_REVIEW_CODE
        type: string
        value: review_adr_proposed
    certificate_digest: 82bde39f1d94dbaafaec5a600471eef106e6cff2d9f7eb69cd336bf14637b918
    claim_bindings:
      - claim_key: CLAIM-C3EEAB6C1BBB59F7
        requirement_id: REQ-kibi-lifecycle-review-codes
        fact_id: FACT-adr-proposed-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review_adr_proposed
---
Proves that the proposed ADR review code shall be review_adr_proposed, against the code Kibi reads at ingest.
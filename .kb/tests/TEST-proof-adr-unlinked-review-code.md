---
title: The unlinked ADR review code shall be review_adr_unlinked, by a regex proof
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
    - symbol_id: SYM-proof-adr-unlinked-review-code
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-schema6-check-actions-ADR_UNLINKED_REVIEW_CODE
  proves:
    - CLAIM-38F792CCEE6129F9
origin:
  kind: agent
  recorded_at: '2026-10-28T17:26:07.080Z'
id: TEST-proof-adr-unlinked-review-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b10079aa2b2f970fc0db9bb5
    test_id: TEST-proof-adr-unlinked-review-code
    scope: unit
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: e289ac4fed17962f015322d4215867d1af9fe7e83db58de93dcca7e92143ee42
    binding_hash: ebf0e6ada2330cda5bc8cd1ef22fccc66775a7b9419320b0d404e26397fda81d
    fingerprint: 64334923d8f45e62c4826bf2db7677ce8efcc6dd8e9422f1e828b69376233da6
    fingerprint_components:
      contract: e289ac4fed17962f015322d4215867d1af9fe7e83db58de93dcca7e92143ee42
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
      - symbol_id: SYM-proof-adr-unlinked-review-code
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
      test_id: TEST-proof-adr-unlinked-review-code
      pattern:
        symbol_id: SYM-schema6-check-actions-ADR_UNLINKED_REVIEW_CODE
        type: string
        value: review_adr_unlinked
    certificate_digest: eefdc3f9f560dff2d12e26b64d6812d1f9d7273fc5e6712c6275ac7345feb13e
    claim_bindings:
      - claim_key: CLAIM-38F792CCEE6129F9
        requirement_id: REQ-kibi-lifecycle-review-codes
        fact_id: FACT-adr-unlinked-review-code
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: review_adr_unlinked
---
Proves that the unlinked ADR review code shall be review_adr_unlinked, against the code Kibi reads at ingest.
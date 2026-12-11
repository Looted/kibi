---
title: Firm edit confirmation shall be switched by KIBI_CONFIRM_FIRM_EDITS, by a regex proof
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
    - symbol_id: SYM-proof-confirm-firm-edits-env
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-agent-core-confirm-firm-edits-env
  proves:
    - CLAIM-779A77B3EC880CE7
origin:
  kind: agent
  recorded_at: '2026-10-29T16:31:24.329Z'
id: TEST-proof-confirm-firm-edits-env
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3bfd5077555d90dc2515c549
    test_id: TEST-proof-confirm-firm-edits-env
    scope: unit
    outcome: passed
    code_snapshot: 37c52f6208bd0fc02266ecf714172e74d4bd503bc02f34e2975e62d70720c621
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-11T04:49:37.136Z'
    finished_at: '2026-12-11T04:53:16.598Z'
    artifact_digest: 792c7b8495ad854872d890de75cf1d3c712ee7f6da694f3b0eb399cf1331e235
    contract_hash: 3184028bca041af0c8fccc9f364642d9bf740fd7b8c52c1e5a78cea6c74179e2
    binding_hash: a1881929f9335a17d5d5d789cfd9b07ab17d8201b189cb8daeb519781223faa7
    fingerprint: 524dd1dde5b3fd2a8c3c0e4e0775c2e8c441f9a89c99d72305e761263ec9a55b
    fingerprint_components:
      contract: 3184028bca041af0c8fccc9f364642d9bf740fd7b8c52c1e5a78cea6c74179e2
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
      - symbol_id: SYM-proof-confirm-firm-edits-env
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
      test_id: TEST-proof-confirm-firm-edits-env
      pattern:
        symbol_id: SYM-agent-core-confirm-firm-edits-env
        type: string
        value: KIBI_CONFIRM_FIRM_EDITS
    certificate_digest: 9197791c5a7b0f5b3a1e65c5b5066f697fdec28c222ea0d2b90eb272b0842526
    claim_bindings:
      - claim_key: CLAIM-779A77B3EC880CE7
        requirement_id: REQ-agent-core-hook-limits
        fact_id: FACT-confirm-firm-edits-env
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: KIBI_CONFIRM_FIRM_EDITS
---
Proves that firm edit confirmation shall be switched by KIBI_CONFIRM_FIRM_EDITS, against the code Kibi reads at ingest.
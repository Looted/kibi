---
title: A signoff gate shall be semantic, scenario, implementation, e2e, evidence or tested, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-signoff-gate-names
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-signoff-model-signoff-gate-labels
  proves:
    - CLAIM-75F9C04B75BBEBCC
origin:
  kind: agent
  recorded_at: '2026-10-28T22:21:43.665Z'
id: TEST-proof-signoff-gate-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8a3a71d08ed5e344b5602e7a
    test_id: TEST-proof-signoff-gate-names
    scope: unit
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: 0bf27168b7e7396d66e884b7de71af04c32e4867149482ba34a6c154c2f6cf2b
    binding_hash: 81ac25bfdeb6d349b8df63f2c6e64bcb088e61b72f9dacff1c116ced7010a19d
    fingerprint: c73ec011d1c477f28e1f149579203ca63d96540e4b01463b10ba5a70b2c8089a
    fingerprint_components:
      contract: 0bf27168b7e7396d66e884b7de71af04c32e4867149482ba34a6c154c2f6cf2b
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
      - symbol_id: SYM-proof-signoff-gate-names
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-signoff-gate-names
      domain:
        symbol_id: SYM-cli-signoff-model-signoff-gate-labels
        members:
          - semantic
          - scenario
          - implementation
          - e2e
          - evidence
          - tested
      results:
        - member: semantic
          outcome: passed
        - member: scenario
          outcome: passed
        - member: implementation
          outcome: passed
        - member: e2e
          outcome: passed
        - member: evidence
          outcome: passed
        - member: tested
          outcome: passed
    certificate_digest: 86f278073c6725943d05214d2a14cce2262f0e0c011b577cf69364f06294a02a
    claim_bindings:
      - claim_key: CLAIM-75F9C04B75BBEBCC
        requirement_id: REQ-kibi-signoff-labels
        fact_id: FACT-signoff-gate-names
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - e2e
            - evidence
            - implementation
            - scenario
            - semantic
            - tested
---
Proves that a signoff gate shall be semantic, scenario, implementation, e2e, evidence or tested, against the code Kibi reads at ingest.
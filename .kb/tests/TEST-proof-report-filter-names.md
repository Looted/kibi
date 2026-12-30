---
title: A health report filter shall be all, proved, tested, attention, below_floor, pending_reproof, stale or contradiction, by an exhaustive proof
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
    - symbol_id: SYM-proof-report-filter-names
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-report-filters
  proves:
    - CLAIM-9F74F3CE7D64FDC4
origin:
  kind: agent
  recorded_at: '2026-10-29T10:25:13.891Z'
id: TEST-proof-report-filter-names
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-35911d32d2e96166d5d16950
    test_id: TEST-proof-report-filter-names
    scope: unit
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:44.509Z'
    finished_at: '2026-12-30T11:45:02.224Z'
    artifact_digest: 011cccd2d3a12a80321499e0e3649f8942e538dc0d0f0cd5cfef71dc55d62aa7
    contract_hash: 8e9d164a2ab4c9c00662583660981132c7123f85277d8f88a7a5c5f9095ff039
    binding_hash: 0dd3d89b7795667b73b9317f0517835abf3c31ff47cb1c5e4ef732ac44dfd197
    fingerprint: 8e6de29e9f410acd4d62915f7aba9d11f0d19eb8c53aca8b241e5150d1b842b6
    fingerprint_components:
      contract: 8e9d164a2ab4c9c00662583660981132c7123f85277d8f88a7a5c5f9095ff039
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
      - symbol_id: SYM-proof-report-filter-names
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
      test_id: TEST-proof-report-filter-names
      domain:
        symbol_id: SYM-cli-report-filters
        members:
          - all
          - proved
          - tested
          - attention
          - below_floor
          - pending_reproof
          - stale
          - contradiction
      results:
        - member: all
          outcome: passed
        - member: proved
          outcome: passed
        - member: tested
          outcome: passed
        - member: attention
          outcome: passed
        - member: below_floor
          outcome: passed
        - member: pending_reproof
          outcome: passed
        - member: stale
          outcome: passed
        - member: contradiction
          outcome: passed
    certificate_digest: 3a9f2f82d91329514ff755b5a0347da8d86de1ab9395f528fcefeacda69023fd
    claim_bindings:
      - claim_key: CLAIM-9F74F3CE7D64FDC4
        requirement_id: REQ-kibi-report-filters-and-gates
        fact_id: FACT-report-filter-names
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - all
            - attention
            - below_floor
            - contradiction
            - pending_reproof
            - proved
            - stale
            - tested
---
Proves that a health report filter shall be all, proved, tested, attention, below_floor, pending_reproof, stale or contradiction, against the code Kibi reads at ingest.
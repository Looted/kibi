---
title: A legacy config path key shall be requirements, scenarios, tests, facts, adr, flags or events, by an exhaustive proof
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
    - symbol_id: SYM-proof-legacy-config-path-keys
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-canonical-LEGACY_CONFIG_PATH_KEYS
  proves:
    - CLAIM-8AED0D5240EEEB02
origin:
  kind: agent
  recorded_at: '2026-10-28T22:34:00.704Z'
id: TEST-proof-legacy-config-path-keys
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6f2a8d8b49ee461dc0ff9821
    test_id: TEST-proof-legacy-config-path-keys
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: 74ca604df2e9ac181717111c577d13e4f2da2b721d6cc02df8151a4f381c1755
    binding_hash: 287986ab525caf7a63724a3f339cc0251d8b5ba73aaf97f97fcf9a18aab7754e
    fingerprint: d23c6d4427b5cc04651f069ddb12da194a4632a295b650cf84e58b7a7b5ba76d
    fingerprint_components:
      contract: 74ca604df2e9ac181717111c577d13e4f2da2b721d6cc02df8151a4f381c1755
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
      - symbol_id: SYM-proof-legacy-config-path-keys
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
      test_id: TEST-proof-legacy-config-path-keys
      domain:
        symbol_id: SYM-canonical-LEGACY_CONFIG_PATH_KEYS
        members:
          - requirements
          - scenarios
          - tests
          - facts
          - adr
          - flags
          - events
      results:
        - member: requirements
          outcome: passed
        - member: scenarios
          outcome: passed
        - member: tests
          outcome: passed
        - member: facts
          outcome: passed
        - member: adr
          outcome: passed
        - member: flags
          outcome: passed
        - member: events
          outcome: passed
    certificate_digest: e5d84595fce0e606a873fd4e616d8c5daa8732e8bb6bd7ac8ba8c10a0712e05a
    claim_bindings:
      - claim_key: CLAIM-8AED0D5240EEEB02
        requirement_id: REQ-cli-kb-entity-paths
        fact_id: FACT-legacy-config-path-keys
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - adr
            - events
            - facts
            - flags
            - requirements
            - scenarios
            - tests
---
Proves that a legacy config path key shall be requirements, scenarios, tests, facts, adr, flags or events, against the code Kibi reads at ingest.
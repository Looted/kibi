---
id: TEST-mcp-suggest-predicates
title: Predicate suggestion MCP tool behavior tests
status: passing
created_at: 2026-05-30T00:00:00.000Z
updated_at: 2026-06-01T00:00:00.000Z
source: packages/mcp/tests/tools/suggest-predicates.test.ts
tags:
  - mcp
  - ontology
  - predicates
  - unit
links:
  - type: validates
    target: SCEN-mcp-suggest-predicates
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-predicate-suggestion-relevance
      target: default
  success_policy: all_required_first_attempt
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-89a3db615184b7a19fba2c07
    test_id: TEST-mcp-suggest-predicates
    scope: end_to_end
    outcome: passed
    code_snapshot: debb6d0c51d08365cc2dacadc8f1461374ddf7fe6fc283fca0e0776490044337
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-12T10:35:46.462Z'
    finished_at: '2026-12-12T10:47:32.716Z'
    artifact_digest: e9e7fe27f34738256556f3ead0c843a1c191d17870b0e4956612a7690f02611e
    contract_hash: e092b6bf33d7fd29a52293aee3315f2f79eacd27f5ff919cbfef4bcfc58cab1b
    binding_hash: 6b0ce75eda6bd19dbc1d7ea648f897ea1f46dba0904183ba2f374d85a851745f
    fingerprint: 33139d2d3b766b02cc220617d1c855d2dffbe74f55cdacb7d405fff19097cec0
    fingerprint_components:
      contract: e092b6bf33d7fd29a52293aee3315f2f79eacd27f5ff919cbfef4bcfc58cab1b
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
      - symbol_id: SYM-e2e-predicate-suggestion-relevance
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---
Verifies predicate candidate ranking, safe apply-plan generation, existing schema loading, relationship guidance, argument validation, declared-schema argument binding, prohibition polarity preservation, and ontology-gap fallback behavior for `kb_suggest_predicates`.

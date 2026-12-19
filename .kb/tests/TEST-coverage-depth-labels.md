---
id: TEST-coverage-depth-labels
title: Coverage depth label and diagnostic tests
status: passing
source: packages/core/tests/kb.plt
links:
  - type: validates
    target: SCEN-audit-quality-diagnostics-v1
verification_scope: unit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-unit-test-coverage-depth-labels
      target: default
  success_policy: all_required_first_attempt
type: test
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fa93959a13cb7b1a3986d6be
    test_id: TEST-coverage-depth-labels
    scope: unit
    outcome: passed
    code_snapshot: 045847f2d50014219800dcbacc9cc30a30e9596f33603ccdd7fdaeecaac7c83d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T14:49:22.321Z'
    finished_at: '2026-12-19T15:39:38.360Z'
    artifact_digest: 710bf14137a903fe68d04a3c6000eecb670b1677a47f99e8b89b6a483ed934a0
    contract_hash: cc3b1fd6aa2bac840259da8e7170553d3c739c590c6bb6dbfcce61bb429c2bba
    binding_hash: 126ba150f4d822477a19eb378e6e2812a15a0e31f1ab0bd93faf981a3435d498
    fingerprint: a0c75902ca545334509ea7f878651e1bedde35307ab6a851a899acfad912cdcb
    fingerprint_components:
      contract: cc3b1fd6aa2bac840259da8e7170553d3c739c590c6bb6dbfcce61bb429c2bba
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
      - symbol_id: SYM-unit-test-coverage-depth-labels
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---

Validates coverage-depth labels and weak coverage review diagnostics across core, CLI, and MCP coverage surfaces.

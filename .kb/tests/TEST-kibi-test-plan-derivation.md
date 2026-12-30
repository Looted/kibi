---
title: Test plan derivation consumer tests
status: active
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-test-plan-derivation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T04:42:17.056Z'
id: TEST-kibi-test-plan-derivation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-42e9a5484cbae7613190f09d
    test_id: TEST-kibi-test-plan-derivation
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:33:40.195Z'
    finished_at: '2026-12-30T16:26:23.321Z'
    artifact_digest: 82b676f7c9d0a16968f4bc2a1330ff585998ecaf0fa15e6993e522220f512e13
    contract_hash: 7640629fbda5c7f6d54221938741b33a27c65d21ed2d82a2c04ef2d499efe658
    binding_hash: f537c18a7df01cda1539eb92b0ab53700d6886621628f1172d0695459073d52a
    fingerprint: 534062b1c7ae9e00331fb9822071b46e0cd678bc3ce389a1cb62c824dee49c82
    fingerprint_components:
      contract: 7640629fbda5c7f6d54221938741b33a27c65d21ed2d82a2c04ef2d499efe658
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
      - symbol_id: SYM-test-kibi-test-plan-derivation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the built CLI in a fresh workspace: derives a plan through the branch engine, applies its writes with kibi upsert, activates the scenarios and checks coverage, runs the template as written, with one test left and fully implemented, runs the PlUnit template, lists 1003 implementing symbols and the symbols an ADR constrains, and checks paging and refusals.
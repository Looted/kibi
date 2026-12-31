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
    receipt_id: PR-5d8e88436ac81802f29a27a2
    test_id: TEST-kibi-test-plan-derivation
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 7640629fbda5c7f6d54221938741b33a27c65d21ed2d82a2c04ef2d499efe658
    binding_hash: 4912bb03d93c388bd091f31e512952c54791b96df9ca05cbe1222ebdf643fae1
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
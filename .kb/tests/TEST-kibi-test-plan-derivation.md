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
    receipt_id: PR-c2acf3b59b5f06a8b01a1138
    test_id: TEST-kibi-test-plan-derivation
    scope: end_to_end
    outcome: passed
    code_snapshot: 573445914de317a98fa34b6c59bf3e6f3b85e1d56fdbba527b0e201a90442db1
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T05:33:34.195Z'
    finished_at: '2026-12-23T05:34:50.616Z'
    artifact_digest: ebedca486ff3cc2b298e4ef91fe47daa74fba561bb3135262fd7368275397763
    contract_hash: 7640629fbda5c7f6d54221938741b33a27c65d21ed2d82a2c04ef2d499efe658
    binding_hash: 5a78ecb0eea06d6a57989b155c2d10e8fbbb188412f27a8a6e7f4c8109db80cb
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
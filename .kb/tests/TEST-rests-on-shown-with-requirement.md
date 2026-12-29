---
title: Cards, answers and hook rows show what a requirement rests on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-shown-with-requirement
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:18.580Z'
id: TEST-rests-on-shown-with-requirement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e8338e12cfc9522826a02d01
    test_id: TEST-rests-on-shown-with-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: 2f9d04a5def4b04ee8267f3a5b4797fb85ed5e9c0bd8c8b53ac89c4b003024fa
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-29T11:37:29.483Z'
    finished_at: '2026-12-29T11:37:29.785Z'
    artifact_digest: e7893936a6d5c9372f70e616db25b6d919f5430110c13a04ad30a2027360cc6b
    contract_hash: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
    binding_hash: 8d416e8f1dbd7eee9e7e092f74d23f3518705108fbff3163799daf1c4d147e59
    fingerprint: a314a7a117e46643901ebc556cfdab7804fd8411498d74dafce14419cff80e6b
    fingerprint_components:
      contract: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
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
      - symbol_id: SYM-test-rests-on-shown-with-requirement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-shown-with-requirement: the retrieval card adds a rests on line for a current requirement only, the summary reads rests_on as a block or flow list and the hook row names two assumptions and counts the rest, and the kb_search answer reads rests_on with each governing requirement.
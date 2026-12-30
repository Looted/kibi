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
    receipt_id: PR-5db64199761b41249f2f706e
    test_id: TEST-rests-on-shown-with-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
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
---
title: One event script passes against every hook runner and both OpenCode entries
status: passing
tags:
  - hooks
origin:
  kind: agent
  recorded_at: '2026-12-17T16:18:16.982Z'
id: TEST-host-matrix-event-script
type: test
priority: must
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-host-matrix-event-script
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f9f1d7e07d608652a5f8fd9e
    test_id: TEST-host-matrix-event-script
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
    binding_hash: d4ace49fc763186c8b706c2d0babecd523027b32b7afb0a5ded9f4ad13bd19f2
    fingerprint: 1118ff049511c49a82134c6fc43b638a269b4f2faf65fe19937d1e50fa519b7a
    fingerprint_components:
      contract: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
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
      - symbol_id: SYM-test-host-matrix-event-script
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs one event script against every hook runner and both OpenCode entries, reading host gaps from the capability table.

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
    receipt_id: PR-608566d99f1248698f5f0a5f
    test_id: TEST-host-matrix-event-script
    scope: end_to_end
    outcome: passed
    code_snapshot: cc2d608c4c929544caef01896474a55f3f252f67e9b7af84f1878549c81b081a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T03:51:32.445Z'
    finished_at: '2026-12-25T03:53:41.536Z'
    artifact_digest: d11fd4c729d4ba045906f5938519f8de18155bca01e2cbac0eddc80dec5b75b4
    contract_hash: 734e977cc0a2473dd1199d02045d110b68a23930d3c86b4617a6244fd5401717
    binding_hash: 74567c63c19e5329d0d8c55027085aebb1657e50d33d1efe04e68a4fe92d3763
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

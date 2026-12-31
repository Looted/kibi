---
title: 'End-to-end: the session state store stays private to its user'
status: passing
tags:
  - agent-core
  - e2e
text_ref: packages/agent-core/tests/session-state-store.end-to-end.test.ts
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-shared-session-state-private-end-to-end
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T22:49:06.179Z'
id: TEST-shared-session-state-private-end-to-end
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-243818a7c47717027b3056b0
    test_id: TEST-shared-session-state-private-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: f228d03c1e7c6244ef071c6fec1e23fdde40f473ff832e78771022b9d0ccfb22
    binding_hash: 95edb85cd83c72e5f585835c4fe486af79182813991940b56d06485aa4d99684
    fingerprint: 63d87be2a9649f199820922c4574db69c07595dfb09d148c87b3eb72b50900e1
    fingerprint_components:
      contract: f228d03c1e7c6244ef071c6fec1e23fdde40f473ff832e78771022b9d0ccfb22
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
      - symbol_id: SYM-test-shared-session-state-private-end-to-end
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Real temporary directories and Node processes through the public entry point: where the state lands and with which modes, six processes writing at once, symlinked directories and a directory another user owns.
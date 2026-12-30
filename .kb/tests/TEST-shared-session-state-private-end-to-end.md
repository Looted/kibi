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
    receipt_id: PR-989d6b1808f951387212d547
    test_id: TEST-shared-session-state-private-end-to-end
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:06:22.365Z'
    finished_at: '2026-12-30T11:47:45.668Z'
    artifact_digest: f3f2244c9096ffb039544b79f91bbe0401ee986a40972e48d605cf457e26eabb
    contract_hash: f228d03c1e7c6244ef071c6fec1e23fdde40f473ff832e78771022b9d0ccfb22
    binding_hash: 5db78744310e94b045540dd5d656edff768fea1013ea0db92093a169bd41d390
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
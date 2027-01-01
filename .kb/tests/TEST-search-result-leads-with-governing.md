---
title: A kb_search result leads with what governs
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - search
  - answer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-result-leads-with-governing
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T09:46:49.869Z'
id: TEST-search-result-leads-with-governing
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-fd7f9aadbbe2757de0f97662
    test_id: TEST-search-result-leads-with-governing
    scope: end_to_end
    outcome: passed
    code_snapshot: 20c5f412998e063a0a5c6ad074ce886bd624e1d39aa91e3d96cbfa871d675efd
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T13:19:11.283Z'
    finished_at: '2027-01-01T14:05:52.847Z'
    artifact_digest: e73ea1c6bd8bf8b43c91fff3f75dbb013f599a15435ac60a90480730e2602b1d
    contract_hash: 80ee0111ef8034ec93b3f1f9a82e85801f66d4d79f6394f8bdf12e78ff943b76
    binding_hash: 85799989d8dbbf5bf1d7f5787330eb474ed975b0f632dc99d1dcda0526f5af70
    fingerprint: be42775bcb3c3f1aeaaa5d66276dfbda0310ff90430fbd75d591798b92e6c74f
    fingerprint_components:
      contract: 80ee0111ef8034ec93b3f1f9a82e85801f66d4d79f6394f8bdf12e78ff943b76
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
      - symbol_id: SYM-test-search-result-leads-with-governing
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-search-result-leads-with-governing: see the scenarios it validates.
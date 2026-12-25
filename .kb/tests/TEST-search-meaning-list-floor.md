---
title: Meaning list floor through the kibi CLI
status: passing
priority: should
tags:
  - search
  - retrieval
  - cli
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-search-meaning-list-floor
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T10:08:23.646Z'
id: TEST-search-meaning-list-floor
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-8b67d5c5b75b4ea1763feee6
    test_id: TEST-search-meaning-list-floor
    scope: end_to_end
    outcome: passed
    code_snapshot: 80c88b36d70df472ff2728a86a8b7391b287ca366fb49e8e3d77ec484a3ab8a5
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T10:11:55.079Z'
    finished_at: '2026-12-25T10:12:44.875Z'
    artifact_digest: 22ce9006b1e7b71e2fe24ca1d29e194c8e31e195af38b6c9c4cfcdbd333696d8
    contract_hash: f985402e5f8d226f3f6a3100055849e10a6637a32d05db0bb11bd52d74b8a82e
    binding_hash: d636f4f970e53ce09260376191204ae705c1f680aa54fadfa8e70cc28b6bc5be
    fingerprint: 062cef2c118b7c2253dcb5c158ed6d725c01a9eefe116ea91181b3fb5e75c302
    fingerprint_components:
      contract: f985402e5f8d226f3f6a3100055849e10a6637a32d05db0bb11bd52d74b8a82e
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
      - symbol_id: SYM-test-search-meaning-list-floor
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/search-meaning-list-floor.test.ts: kibi search on the built CLI with an installed search hints plugin whose fixed scores sit on either side of the floor. A decision scoring 0.27 is listed; one scoring 0.2699 or 0.22 is not.
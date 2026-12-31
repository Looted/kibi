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
    receipt_id: PR-3774ef329a8edee529346ffb
    test_id: TEST-search-meaning-list-floor
    scope: end_to_end
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: f985402e5f8d226f3f6a3100055849e10a6637a32d05db0bb11bd52d74b8a82e
    binding_hash: ad83ffd69f2091c020102027ff8e3bae9d67f0e4b7794e40f1693d792614f29a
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
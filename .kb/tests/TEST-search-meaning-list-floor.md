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
    receipt_id: PR-2eae02021a46867cde151414
    test_id: TEST-search-meaning-list-floor
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c66ee73fd71969b6439f3a61a64ce4e2ad098d878ba94c1055c63dffa4cba7a
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T21:52:58.424Z'
    finished_at: '2027-01-01T22:03:56.263Z'
    artifact_digest: 9a82f5767b9431b82fcd80b397d32722ceaa916ea9a525a775d19cf04f54e3c7
    contract_hash: f985402e5f8d226f3f6a3100055849e10a6637a32d05db0bb11bd52d74b8a82e
    binding_hash: 7f89e6e4e62f4f62fea0b22467de001b670018f0b974e645658f7c6c213f2a35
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
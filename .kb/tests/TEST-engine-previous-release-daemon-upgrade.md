---
title: An upgraded Windows engine client starts no second writer beside the previous release's daemon
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-12-23T02:54:04.026Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-previous-release-daemon
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-previous-release-daemon-upgrade
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2b8fe085c1470af846c9781e
    test_id: TEST-engine-previous-release-daemon-upgrade
    scope: end_to_end
    outcome: passed
    code_snapshot: 2acc5f93ed8fd5efbf2ca2ded512e29aca8ad69c07410b1592a65f4751e439aa
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T04:23:16.653Z'
    finished_at: '2026-12-23T04:23:17.254Z'
    artifact_digest: 30320bae368b1037213334db505e786869444ba49278811dc7a1ee63798dfb37
    contract_hash: 710e47d5ff71e084bbf88fa870082e715e887978fccde0a99d4a3e1c30c17de9
    binding_hash: 8d4eee386e74c8ad2818844eea87e516a846044243a0db68a8d20a60968702be
    fingerprint: 52725db176f16063214cf7421179c1027fd3583d799ba8f2fe0ab62bcb134dd9
    fingerprint_components:
      contract: 710e47d5ff71e084bbf88fa870082e715e887978fccde0a99d4a3e1c30c17de9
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
      - symbol_id: SYM-test-engine-previous-release-daemon
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Starts an engine client as an upgraded Windows install would, with the previous release's PID file naming a live process. Missing that file would put a second writer beside a daemon that is still saving, so the platform name is stubbed to run this where Windows is not available.
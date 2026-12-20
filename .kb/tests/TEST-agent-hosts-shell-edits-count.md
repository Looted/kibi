---
title: Shell in-place edit detection
status: passing
priority: must
verification_scope: end_to_end
tags:
  - hooks
  - agent-core
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-hosts-shell-edits-count
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T17:02:43.765Z'
id: TEST-agent-hosts-shell-edits-count
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3cdcefce5d7aa29a153c5500
    test_id: TEST-agent-hosts-shell-edits-count
    scope: end_to_end
    outcome: passed
    code_snapshot: 64d8c0960710322470f1a24fa08a9638a96aa23eef740f2d04855ff1314dd359
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T23:55:40.958Z'
    finished_at: '2026-12-20T00:36:36.159Z'
    artifact_digest: 8cdb424b5c02871cf5c9b2deaaa5a9ae4a2952bc3a1f15199729985632329979
    contract_hash: 9a40d9624ea126d020318082e716ed061048e6fa4cf8024f6945f863dd1d415e
    binding_hash: 08606722f1fe0f19a4ffd11bc53adddeb6195baae4082a5bfe3db98d919182f8
    fingerprint: 8c1895066a449f69bc483d2f8a0f1002900b5aa339156cccd7fe47ab2ee1ac08
    fingerprint_components:
      contract: 9a40d9624ea126d020318082e716ed061048e6fa4cf8024f6945f863dd1d415e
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
      - symbol_id: SYM-test-agent-hosts-shell-edits-count
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the shared shell edit parser every host hook uses on in-place edits (sed -i, perl -i, redirections, tee, bash -c scripts as a string and as argv) and on reads and other tools (packages/agent-core/tests/bash-command.test.ts).

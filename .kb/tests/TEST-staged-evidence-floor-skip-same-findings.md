---
title: Staged evidence floor store-copy skip tests
status: passing
priority: must
verification_scope: end_to_end
tags:
  - check
  - staged
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-staged-evidence-floor-skip-same-findings
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T23:28:31.278Z'
id: TEST-staged-evidence-floor-skip-same-findings
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-819cf6005282af9a5ac5a583
    test_id: TEST-staged-evidence-floor-skip-same-findings
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 519e1495350d05fd6ae68e201de2f005d5c6879301b945cd62b315b623d23d30
    binding_hash: 1c3b5287aa3b269a93781e74f4a1d24958160a690de9833668acecc7e5d2ea7a
    fingerprint: 5d7567feda1c49f82c7d3e744f89f266d93cdfbaf2ce128b836d388bace40dcc
    fingerprint_components:
      contract: 519e1495350d05fd6ae68e201de2f005d5c6879301b945cd62b315b623d23d30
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
      - symbol_id: SYM-test-staged-evidence-floor-skip-same-findings
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Syncs a requirement under its id name, a descriptive name and a legacy number, then judges the same staged approval removal with the store-copy skip and with the full store copy, and asks the skip itself which ids a synced store can hold.
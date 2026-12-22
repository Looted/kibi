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
    receipt_id: PR-e8723f900d936f8427c72b96
    test_id: TEST-staged-evidence-floor-skip-same-findings
    scope: end_to_end
    outcome: passed
    code_snapshot: 0f118eb22ae607d264534c30fa29c7c1ee01c0cb95dd6f16c01f9dfd67f81f21
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T04:46:10.664Z'
    finished_at: '2026-12-22T05:01:19.636Z'
    artifact_digest: bac2d98bdfad91cc8297780e809697d4812632ec1ab4d987d5cd7062e5139058
    contract_hash: 519e1495350d05fd6ae68e201de2f005d5c6879301b945cd62b315b623d23d30
    binding_hash: dc63b1db806a9ad17250305fba8a25ec2b611c924df967e802953ea4fb22e108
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
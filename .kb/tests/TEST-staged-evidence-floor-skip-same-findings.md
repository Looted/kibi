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
    receipt_id: PR-98c5799cc66309e9db134952
    test_id: TEST-staged-evidence-floor-skip-same-findings
    scope: end_to_end
    outcome: passed
    code_snapshot: e68d5d1f47c6d62e6c6c14ba65008445ac79b1c0ffdb3f5eaa7de5803a6ea875
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T16:18:40.117Z'
    finished_at: '2026-12-18T16:19:01.331Z'
    artifact_digest: 773dedcc747432419efb89a7476b7685bd793c3f062c28991db7f2b89c4410b3
    contract_hash: 519e1495350d05fd6ae68e201de2f005d5c6879301b945cd62b315b623d23d30
    binding_hash: bf997de179305490f149f55f4615138b21e4dae5349c9a89d14f1c34031688be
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
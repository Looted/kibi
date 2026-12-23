---
title: A coordinate refresh writes YAML timestamps back in UTC with a Z
status: passing
verification_scope: end_to_end
text_ref: packages/cli/tests/consumer/yaml-rewrite.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-22T21:09:52.544Z'
id: TEST-yaml-rewrite-utc-timestamps
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-yaml-rewrite-utc-timestamps
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b035c23df8ff6e60135f12e2
    test_id: TEST-yaml-rewrite-utc-timestamps
    scope: end_to_end
    outcome: passed
    code_snapshot: 8eb83007a9ead325ca521b6a9a9e859bdbda4acd9076ac7f662739f0389f9dec
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-23T22:50:32.588Z'
    finished_at: '2026-12-23T22:50:42.657Z'
    artifact_digest: 1543cb80d470b6bd24fbdfd7f422fba447d4918b026e4c9caa96b5257896055b
    contract_hash: 58d3516196186acde92aebc725115a8226fb1d0fc886b80fea5e5694f1e3ca18
    binding_hash: 14824424655858eff09e72dbab833453100752f39f7b470d4c64d9b3df27793e
    fingerprint: 54aa8515e3fc62d34f062899f28978750e13327b0e0c589a4b190661bf858b4c
    fingerprint_components:
      contract: 58d3516196186acde92aebc725115a8226fb1d0fc886b80fea5e5694f1e3ca18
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
      - symbol_id: SYM-test-yaml-rewrite-utc-timestamps
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi sync --refresh-symbol-coordinates on a manifest with unquoted UTC and offset timestamps and reads the rewritten file.

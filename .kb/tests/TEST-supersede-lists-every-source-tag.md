---
title: A supersede plan lists every source line that tags the superseded requirement
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - supersede
text_ref: packages/cli/tests/operations/supersede-inventory.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-supersede-lists-every-source-tag
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T15:03:29.462Z'
id: TEST-supersede-lists-every-source-tag
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-24dd09f87ac10a66dafc1bd0
    test_id: TEST-supersede-lists-every-source-tag
    scope: end_to_end
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:38:25.697Z'
    finished_at: '2026-12-30T16:21:47.490Z'
    artifact_digest: 8e6542cdc92dc19321a47b827a444402d703a9e6e20d8925d064eb4839a46cd1
    contract_hash: 636d2f2ba56034f2ba1ce1fed2f59583f1d1032b8de98d9ca4d016ab9340f4bc
    binding_hash: 3022ee4e70ea7a8ef181031139e274c91293801dd8ac78ff635a878a37b08ccc
    fingerprint: 362e183a542db9286ad0e5513cd61df0ea3f7db7908956be3fb443bde2b610bc
    fingerprint_components:
      contract: 636d2f2ba56034f2ba1ce1fed2f59583f1d1032b8de98d9ca4d016ab9340f4bc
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
      - symbol_id: SYM-test-supersede-lists-every-source-tag
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the reference inventory returns every tracked source line that names the superseded requirement with its file and line, never a longer id that only starts with it, and that the applied supersede plan leaves every source file untouched.
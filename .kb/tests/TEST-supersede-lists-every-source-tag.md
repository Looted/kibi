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
    receipt_id: PR-5771b5d85248f87e1ec75ea9
    test_id: TEST-supersede-lists-every-source-tag
    scope: end_to_end
    outcome: passed
    code_snapshot: 8eee405170ab658ade86901dbd34e06fec9696e6961e96068d64d4cedba3cecc
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-16T15:23:35.365Z'
    finished_at: '2026-12-16T15:24:11.131Z'
    artifact_digest: 8db589ee44bbfb53cc2d53aa8c827f26c8d9afd8219736ce97da27765254bf23
    contract_hash: 636d2f2ba56034f2ba1ce1fed2f59583f1d1032b8de98d9ca4d016ab9340f4bc
    binding_hash: a0c4b309b43c0d704730a2b396b57811aebd93e52e5a0e1500b60cd516310f7e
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
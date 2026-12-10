---
title: Cards, answers and hook rows show what a requirement rests on
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-shown-with-requirement
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-08T17:24:18.580Z'
id: TEST-rests-on-shown-with-requirement
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-81515679e96cf81ae6857e8c
    test_id: TEST-rests-on-shown-with-requirement
    scope: end_to_end
    outcome: passed
    code_snapshot: 37c52f6208bd0fc02266ecf714172e74d4bd503bc02f34e2975e62d70720c621
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T14:59:07.937Z'
    finished_at: '2026-12-10T14:59:08.150Z'
    artifact_digest: 756751b9da99e3534f33d5d355fe8a4032071e03c035a12ca3df137b81eec840
    contract_hash: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
    binding_hash: 68c125b76c3e9dc486ee735293f83abbe6f63cb6f9d6807697f216d1ac91d52d
    fingerprint: a314a7a117e46643901ebc556cfdab7804fd8411498d74dafce14419cff80e6b
    fingerprint_components:
      contract: 84adbad28ccd6cf886f557694f16074db9dc027d66f991cafd7eedf6fd90c000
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
      - symbol_id: SYM-test-rests-on-shown-with-requirement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-shown-with-requirement: the retrieval card adds a rests on line for a current requirement only, the summary reads rests_on as a block or flow list and the hook row names two assumptions and counts the rest, and the kb_search answer reads rests_on with each governing requirement.
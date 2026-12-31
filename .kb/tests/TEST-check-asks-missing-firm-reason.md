---
title: kb_check asks for the reason a firm requirement lacks
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - reason
  - firm-edit
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-check-asks-missing-firm-reason
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-16T14:36:13.433Z'
id: TEST-check-asks-missing-firm-reason
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d11d5e514b2741df3ff1620f
    test_id: TEST-check-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 127df665f575f5894dfd3fc0dbe64f3205e742568262faa435ffd982e70673b6
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T14:56:53.035Z'
    finished_at: '2026-12-31T16:28:07.036Z'
    artifact_digest: 89105ecd21b7670a634219eda12902e087d0d0539739ba817df1b4118e9c03ee
    contract_hash: 632de939eb81a448a22905b27f398580c9f6846c9e6d7885e6bba1ac64d09f9b
    binding_hash: f00eb2c6df43cae02a2efd7377938894da887a9d08550be2c031a1dc4e5628ab
    fingerprint: 63d269cfd75ebaa91763aa0df7045eb3a09a0d7fc0440a8b09dbb3f998660498
    fingerprint_components:
      contract: 632de939eb81a448a22905b27f398580c9f6846c9e6d7885e6bba1ac64d09f9b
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
      - symbol_id: SYM-test-check-asks-missing-firm-reason
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-check-asks-missing-firm-reason: through the real CLI, kibi check --staged and kibi check --changed warn, without blocking, about a firm requirement with no recorded reason whose code a change edits, name the requirement, give the ask and the kb_upsert that records it, and add nothing for a requirement with a recorded reason or a recorded note that the person gave none. Unit tests cover the cap of five listed warnings, the count of the rest and the kb_check changed result's non-required next action.

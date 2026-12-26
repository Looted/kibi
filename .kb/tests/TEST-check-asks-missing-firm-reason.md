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
    receipt_id: PR-6ccaa81ebd0e783bc2daaabf
    test_id: TEST-check-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: 70b138f5ac3a55789a209778f2c2de66e11875ae292ef9a077b325cc19b233d2
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T02:48:40.223Z'
    finished_at: '2026-12-26T02:50:27.924Z'
    artifact_digest: 10681c11d559095916434f0d1715df7012afcdb1eaa60d53d090ca777d4d9882
    contract_hash: 632de939eb81a448a22905b27f398580c9f6846c9e6d7885e6bba1ac64d09f9b
    binding_hash: c7323670efe000a10bb0b6158a79ed95c3ce6fd7b84166d3f61f9c4dd4c1671b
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

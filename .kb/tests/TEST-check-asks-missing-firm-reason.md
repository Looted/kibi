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
    receipt_id: PR-239cb49a78719596542a7b71
    test_id: TEST-check-asks-missing-firm-reason
    scope: end_to_end
    outcome: passed
    code_snapshot: fd02526407a1b967a0d88fcb8793a5925d309e3072808b5663def06608e43e36
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T08:01:07.380Z'
    finished_at: '2026-12-21T08:15:55.728Z'
    artifact_digest: 6e09a736a08915885318783b2308eee57ccc8f3faa4a3aaa1a0903e04db94f8a
    contract_hash: 632de939eb81a448a22905b27f398580c9f6846c9e6d7885e6bba1ac64d09f9b
    binding_hash: b0e269854daba8684ae348e98e5128727e546319798cbf3a0e1c25b9512c0bf3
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

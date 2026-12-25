---
title: Predicate replacement plan diagnostics tests
status: passing
tags:
  - modeling
  - predicates
  - replacement-plan
priority: must
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-09: onboarding evaluation round 9 finding K20'
  recorded_at: '2026-10-09T07:21:50.285Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-model-predicates-replacement-diagnostics
      target: default
  success_policy: all_required_first_attempt
id: TEST-model-predicates-replacement-diagnostics
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ab82511d902579e6f68bb5d1
    test_id: TEST-model-predicates-replacement-diagnostics
    scope: end_to_end
    outcome: passed
    code_snapshot: 584517195e20496dbf64acfe6ebc1129083328fc1ad25f00ece7407612d9bb5b
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-25T16:36:30.657Z'
    finished_at: '2026-12-25T17:41:38.376Z'
    artifact_digest: b4d87cf9c324903d77837648ba99d6d2ea257fb946e47be0f99c27ad647af1cf
    contract_hash: 128d08307beffcc155cd8f640d079ad4c66cae0527d4f6f8a24dd288eb674b72
    binding_hash: 107bfce9ba3fc5db6ccc3e8aeea3b9d6f2ddbf1957ef8a0cbc8e485ccb4ba99f
    fingerprint: 6e38a2aadb1c379700b321e39599705a8a3974b3530b1a359c11e8f6ee6e9c57
    fingerprint_components:
      contract: 128d08307beffcc155cd8f640d079ad4c66cae0527d4f6f8a24dd288eb674b72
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
      - symbol_id: SYM-test-model-predicates-replacement-diagnostics
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the MCP predicate plan round-trip suite, which applies a grounding replacement plan step by step against a live KB and asserts that the findings kb_check reports after each step equal the plan's expected.kbCheckAfterStep (nothing, then both logic-coverage and strict-req-fact-pairing, then nothing), and the suggest-predicates existing-grounding suite, which checks the expected field, the rollback condition and the prose instructions of the replacement plan.
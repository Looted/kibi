---
title: Derived titles are whole phrases and modeled requirements get readable ids
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-derived-titles
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-31T21:19:59.092Z'
id: TEST-kibi-derived-titles-and-ids
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-29ec5cdcf3ae95bb928f958b
    test_id: TEST-kibi-derived-titles-and-ids
    scope: end_to_end
    outcome: passed
    code_snapshot: 893212130bf60ea67c8a8d1a96dc7c57e0d66cd550a0e208eab456c41ee335a7
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:29:54.052Z'
    finished_at: '2027-01-01T04:30:14.991Z'
    artifact_digest: 293e94e455e541e8e42067558e69042c307a5076fbc68373aa2fdc57ad933556
    contract_hash: 40fd955bc837609029f0825799758dba6b6b271aea64e89e4a477a7c989c41a0
    binding_hash: 94bfc875695168a63e31486ea4fcc57fcb94d78f4d079f039dd586d2f6b6a2e4
    fingerprint: 14c6e87602d6c95f6febdd02920c48e3ea2c071ff0f7e49885ba8c554b7e6f67
    fingerprint_components:
      contract: 40fd955bc837609029f0825799758dba6b6b271aea64e89e4a477a7c989c41a0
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
      - symbol_id: SYM-test-kibi-derived-titles
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves through the built CLI that a long statement recorded with kb_record and superseded with kibi supersede is titled with a whole phrase of it, and that kb_model given no id names a strict requirement from the words of its statement and titles its facts with the claim. A false pass would be a title ending in an ellipsis, a hashed id or a key-and-value fact title.

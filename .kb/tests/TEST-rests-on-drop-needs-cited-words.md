---
title: Dropping what a superseded requirement rested on needs cited words
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-drop-needs-cited-words
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T12:03:04.144Z'
id: TEST-rests-on-drop-needs-cited-words
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3eabfa2275761ad40ddc5b05
    test_id: TEST-rests-on-drop-needs-cited-words
    scope: end_to_end
    outcome: passed
    code_snapshot: 54ebe14f0895752bbf9acd484f17174c3a6a1a550658b6aa356a075d5986d4b0
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T04:45:54.978Z'
    finished_at: '2026-12-21T04:46:51.545Z'
    artifact_digest: 4cc725af871895c7ef4faa94f440e9e0b95d11c46d2a84cc0bcb3125e027e1bb
    contract_hash: f81075b8db8e6c16ea2336b192f093822c60d2f087b5ae85619e24a30828ed7d
    binding_hash: 3949407512e9ec13d07fd0f4dd6cb40fe056520beb94c5f9874bcdd4c0f3ec22
    fingerprint: 92fcbab76e967baaef8cde87a256b6c189ee92f92c31153b450204e006c1ca84
    fingerprint_components:
      contract: f81075b8db8e6c16ea2336b192f093822c60d2f087b5ae85619e24a30828ed7d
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
      - symbol_id: SYM-test-rests-on-drop-needs-cited-words
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-drop-needs-cited-words through kb_upsert on a throwaway knowledge base: a superseding write whose rests_on is empty, or leaves out an assumption or a stopgap sentence of the old reason, is stored with that item kept in rests_on and a note naming it, unless origin.ref quotes the person saying it no longer holds; one that quotes them is stored without it and says what it left out.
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
    receipt_id: PR-6f27c1000aae9723ddf316bd
    test_id: TEST-rests-on-drop-needs-cited-words
    scope: end_to_end
    outcome: passed
    code_snapshot: 90b93a2eaab00709d1cfd74e18b9569acae3f882bdaf72337239dbe0011e624c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T11:03:44.509Z'
    finished_at: '2026-12-30T11:45:02.224Z'
    artifact_digest: 011cccd2d3a12a80321499e0e3649f8942e538dc0d0f0cd5cfef71dc55d62aa7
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
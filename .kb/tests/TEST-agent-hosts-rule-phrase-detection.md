---
title: Rule phrase detection tests
status: passing
priority: must
tags:
  - hooks
  - agent-core
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-15T18:53:00.751Z'
id: TEST-agent-hosts-rule-phrase-detection
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-hosts-rule-phrase-detection
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e7e0e2a60704b7b911667a05
    test_id: TEST-agent-hosts-rule-phrase-detection
    scope: end_to_end
    outcome: passed
    code_snapshot: 9d8a2393eef1dd5fa97542f18f0bac13f8f125d6169ecee68d9f5610b717f189
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T10:07:08.409Z'
    finished_at: '2026-12-26T10:40:21.597Z'
    artifact_digest: 97b4f7596511410b5ae638bc7742fcbce861590bb1b380241b7737a77dd5713e
    contract_hash: ece754f2da91092e32cfd2789f6009ad5c877be637defc9c36c873cb818dcf7c
    binding_hash: 3bc474f70ec496049cbe8cfd92d9f6d77970f20f2e04494b712ac8bd1e284f46
    fingerprint: 44073919036ec508fd8f1057e67f710a78e507a11a3d23bbf076f0ad4cae3ef4
    fingerprint_components:
      contract: ece754f2da91092e32cfd2789f6009ad5c877be637defc9c36c873cb818dcf7c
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
      - symbol_id: SYM-test-agent-hosts-rule-phrase-detection
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the shared rule detector every host hook uses on prompts with deontic phrases, with never and always as instructions (at the start of a clause, after and, but, so, then or please, after make sure or ensure), with never and always describing current behavior, with questions that are and are not requests, and with rule words inside fenced and inline code (packages/agent-core/tests/decision-guard.test.ts).

A false pass would be a test that checks only prompts the old phrase list already caught, so a descriptive never could still read as a rule unnoticed.
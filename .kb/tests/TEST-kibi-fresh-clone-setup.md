---
title: 'Fresh-clone setup: recorded choices, agent instructions, prepare hooks, auto-compile and the missing-hooks note'
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-11-03T15:26:56.765Z'
id: TEST-kibi-fresh-clone-setup
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-kibi-fresh-clone-setup-verifier
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-17c67efbd6f6af23877b39c4
    test_id: TEST-kibi-fresh-clone-setup
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: ca45d73f2ac20b26f186705e09e42974bc28326827cfb3df5bfa5668c092eff7
    binding_hash: 3818f19de6811d5b75134ad8e1e578423cab078214583936f7f772eab74d069a
    fingerprint: 1eb998857b2c9c6e327be84e9afe5dcf3c645ef9301597e8c3b0ad3af9a9be1c
    fingerprint_components:
      contract: ca45d73f2ac20b26f186705e09e42974bc28326827cfb3df5bfa5668c092eff7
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
      - symbol_id: SYM-kibi-fresh-clone-setup-verifier
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `kibi init`, `kibi hooks install`, `kibi doctor` and the generated `prepare` step in real Git repositories and clones, checks the recorded setup choices, the managed `AGENTS.md` and `CLAUDE.md` sections, the prepare step with and without `kibi-cli` installed, that a store-backed query in a fresh branch compiles the store without touching tracked files unless auto-sync is off, and the session-start note for checkouts without Kibi's hooks (packages/cli/tests/commands/fresh-clone-setup.test.ts, packages/cli/tests/consumer/fresh-branch-store.test.ts, packages/agent-core/tests/checkout-hooks.test.ts).
---
title: A held-out matrix runs on the claude-code host through the CLIs with a stub model, and no other command reaches held-out tasks
status: passing
priority: should
tags:
  - skillopt
  - held-out
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-skillopt-held-out
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-e2e-skillopt-held-out
    target: default
    native_id: documentation/tests/e2e/skillopt-held-out.e2e.ts::skillopt held-out e2e
origin:
  kind: agent
  ref: 'Held-out check on every SkillOpt host: the held-out cohort ran only through the Codex route, so a claude-code or opencode run could not be gated.'
  recorded_at: '2026-12-10T19:55:12.981Z'
id: TEST-e2e-skillopt-held-out
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a0f22af1eae8a998d5b0600f
    test_id: TEST-e2e-skillopt-held-out
    scope: end_to_end
    outcome: passed
    code_snapshot: b19bfe5b3d2b0bca95c178dfa22eac6011479985024c56333bea8516c5ba1610
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-10T20:21:00.202Z'
    finished_at: '2026-12-10T20:28:20.089Z'
    artifact_digest: ab17e3acf5c22930d36217ec03d0a3e8ed872f30101ffdcfac856d1c5db6dac2
    contract_hash: faa8a924ecb22e48ca875b226fcd206f65b063ba8aaa51493afa1836ea043d2a
    binding_hash: 09d1a934509c0f0db4ee0c82414134c0ad3f4531678be3cf0cd189428f4562a1
    fingerprint: f7d552de5bd0f97c09ebf6cb07c99778a28fa085517f2f77409dd888b9985038
    fingerprint_components:
      contract: faa8a924ecb22e48ca875b226fcd206f65b063ba8aaa51493afa1836ea043d2a
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: ff52916af51444648cdbfccd17bd3b6a5798422789eb39111239c68a47d1be46
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-e2e-skillopt-held-out
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context
Runs a full held-out matrix on the claude-code host and its first cells on opencode, with stub executables, so no paid launch is needed. It checks the pinned model, the recorded host and CLI version, one record per cell, the reservation and terminal receipt, the mismatch refusals and that evaluate, confirm and revise reach no held-out task.
---
title: Engine client core-module loading tests
status: passing
priority: must
tags:
  - engine
  - prolog
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T09:59:26.387Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-engine-client-core-modules-from-engine
      target: default
  success_policy: all_required_first_attempt
id: TEST-engine-client-core-modules-from-engine
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e19afa930e94429234bf94c1
    test_id: TEST-engine-client-core-modules-from-engine
    scope: end_to_end
    outcome: passed
    code_snapshot: df6419f4a30366db7f21f17b3d816c92cfdd42615f612647c64e331538589e2a
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-22T22:07:27.763Z'
    finished_at: '2026-12-22T22:26:40.249Z'
    artifact_digest: 01ab160a41dd0bdb066be79d229a7c165e1c4d1f10a78e3688d5da8295b632cc
    contract_hash: 0dab8f101a1fd8dc17a0d8385aff2ae1071a60565d66288f778b515eaf31005f
    binding_hash: 3f69272261406620deeec760c52a809b4857b1e15b82d0b34faf64d89913ea5b
    fingerprint: 434a851c93d765149271e53b0e4d9cb4360414eebed270039dc643572cf5a7e9
    fingerprint_components:
      contract: 0dab8f101a1fd8dc17a0d8385aff2ae1071a60565d66288f778b515eaf31005f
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
      - symbol_id: SYM-test-engine-client-core-modules-from-engine
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Starts SWI-Prolog with kb.pl and discovery.pl loaded from one copy of the core and asks it, as a client of a second copy would, to load discovery.pl: a plain use_module of the second copy is refused with a redefine permission error, and the goal clients send loads the first copy (packages/cli/tests/prolog/core-module-goal.test.ts). The callers' goals are checked in their own suites.

A false pass would be a test whose two copies share one directory, so the redefine refusal never happens and the goal is never shown to pick the engine's copy.
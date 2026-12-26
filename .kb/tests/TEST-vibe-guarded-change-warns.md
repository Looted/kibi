---
title: The Vibe hooks warn the agent about a change of the Kibi level or a lowered required_evidence
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-vibe-guarded-change-warns
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T21:01:25.369Z'
id: TEST-vibe-guarded-change-warns
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f75c9da7aeeb1620b932ca9b
    test_id: TEST-vibe-guarded-change-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: cadcb2281c8a2dc194177634959ae0a7c2bf967c61ec738573b12656bc583b9a
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T15:17:47.882Z'
    finished_at: '2026-12-26T15:49:14.269Z'
    artifact_digest: f06de57005b7990f6a1e1d14ca2d0ba110efebe2c2d920b96f685a6d9f689bef
    contract_hash: f1b858c8a05c4403c54fbae7ce82fd99a43ade69b5008153a7a6dc67b8d95f00
    binding_hash: 61628fc1d817a929bff81a0cbe1d372fd5fbb5f0a2162dfef81b38f431ec6032
    fingerprint: 67d5f0d6a879e13234f0a1fff2b6f20a9957d7b0964894907ae6fa9b77121ac2
    fingerprint_components:
      contract: f1b858c8a05c4403c54fbae7ce82fd99a43ade69b5008153a7a6dc67b8d95f00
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
      - symbol_id: SYM-test-vibe-guarded-change-warns
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in the `Kibi level and required evidence` suites of the Vibe hook tests (and agent-core `level-guard.test.ts` for the shared text). They check that the hook warns the agent that the change is the person's decision and that kibi check --staged blocks the commit until they approve it, and that it does not prompt the person, deny the call or stop it.
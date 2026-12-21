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
    receipt_id: PR-0cfe2d468fa6cf22db7e8991
    test_id: TEST-vibe-guarded-change-warns
    scope: end_to_end
    outcome: passed
    code_snapshot: 33de1e73a72cb29b888ce0d3de871f7df52667f78ba4ebf9e3f8a3fb0b730294
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T21:30:22.477Z'
    finished_at: '2026-12-21T21:32:19.071Z'
    artifact_digest: cc3ef3caa8bea22344dc0bf2d7115652b88385e8d61cff692ba8a5fe11b4ee5e
    contract_hash: f1b858c8a05c4403c54fbae7ce82fd99a43ade69b5008153a7a6dc67b8d95f00
    binding_hash: 580fe733b7cac1a553c0c8df4a179dba80bd390dd85664d25b72bcc28617b759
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
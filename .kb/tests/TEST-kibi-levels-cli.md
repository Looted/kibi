---
title: 'Kibi levels through the CLI: init records the level, check and upsert follow it, and the commit gate reports a new requirement below its floor'
status: passing
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - levels
  - cli
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-levels-cli
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T09:50:59.965Z'
id: TEST-kibi-levels-cli
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-554b2d724f963589e1ecfc92
    test_id: TEST-kibi-levels-cli
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:13.547Z'
    finished_at: '2026-12-31T21:49:13.512Z'
    artifact_digest: 3162aae5e3fe2d3055c69df7901f7c7a16620d992da0ea2c6433412913eab0b2
    contract_hash: 11502147a6e5399c6ce5a88eb4b651936db15b9e6f15ab3167114a033953d703
    binding_hash: 4ea8f4299de97ec2fae2ea8bc7d597b1eec9b2b505a3676ea9928ace30e79165
    fingerprint: 6fc44fc63df240e1f4896906fba0b41c405ad232d5e6daeeda71fcdc52b4a41d
    fingerprint_components:
      contract: 11502147a6e5399c6ce5a88eb4b651936db15b9e6f15ab3167114a033953d703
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
      - symbol_id: SYM-test-kibi-levels-cli
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/commands/kibi-levels.test.ts`, which runs the kibi CLI in a fresh Git repository. kibi init without a terminal records test, or the --level it is given, and refuses an unknown one; at remember a plain kibi check runs the knowledge rules only, reports a tested floor as advice and kb_upsert refuses to raise one; and at test kibi check --staged reports, and does not refuse, a requirement the commit adds below its floor.

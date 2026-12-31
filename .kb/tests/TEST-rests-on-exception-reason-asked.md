---
title: The result asks for the person's reason when a requirement leaves something out of its rule
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - capture
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-rests-on-exception-reason-asked
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-13T09:17:49.120Z'
id: TEST-rests-on-exception-reason-asked
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-86c129f5829020e0d5105b8e
    test_id: TEST-rests-on-exception-reason-asked
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 79082eedaee13210033b2d00ba06e920d715186b310b76b4b595e9ae605eba78
    binding_hash: fc0ba61d52ca7c5546f6ee9f9ea98a205effbac7d677bc8a3e9bd4f82868b434
    fingerprint: 1c0b7cd8f86a69fb07ed91c41caa549f2df9eadd3686ff69688e1b41ec9f25f3
    fingerprint_components:
      contract: 79082eedaee13210033b2d00ba06e920d715186b310b76b4b595e9ae605eba78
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
      - symbol_id: SYM-test-rests-on-exception-reason-asked
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-rests-on-exception-reason-asked: a requirement written with kb_record or kb_upsert that leaves something out of its rule gets a required kb_upsert next action asking for the person's reason, in their words, unless its rests_on holds an entry the person said about the exception.

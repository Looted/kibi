---
title: Engine concurrent read suites
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-read-write-queue
      target: default
    - symbol_id: SYM-test-engine-read-goals
      target: default
    - symbol_id: SYM-test-engine-read-scheduling
      target: default
    - symbol_id: SYM-test-engine-read-pool
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  ref: 'Phase 3 of the kibi check speed plan (concurrent Prolog engine). Maintainer decision, 2026-12-20, approving the requirement as worded: "REQ-prolog-framed-query-protocol, REQ-engine-read-write-queue, REQ-engine-read-goal-classification, REQ-engine-read-connection-pool".'
  approved_by: maintainer
  recorded_at: '2026-12-20T13:06:59.970Z'
id: TEST-engine-concurrent-reads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-088800d7fe09ef848ae7d272
    test_id: TEST-engine-concurrent-reads
    scope: end_to_end
    outcome: passed
    code_snapshot: d8fce5b2034c81ed77cf6f097ea0a2e5dadd622e1b47d0667626f4deeaaa663e
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:32:54.243Z'
    finished_at: '2026-12-21T16:47:54.352Z'
    artifact_digest: 56df565746e1351908807fe8d374827927f38cb6a963c77b5fe1963c8e83a9b3
    contract_hash: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
    binding_hash: 12afa1a5cd8ebc2572ff87e822eba463c7616a9dbdf255d68a8d5f2bb64040ad
    fingerprint: 8053720a8ddf575a175ebcc6ec9a1ae4fe40218b787fcf29da84a8f9a01b1efb
    fingerprint_components:
      contract: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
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
      - symbol_id: SYM-test-read-write-queue
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-goals
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-scheduling
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-pool
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e4f62180676d7b2258126ab8
    test_id: TEST-engine-concurrent-reads
    scope: end_to_end
    outcome: failed
    code_snapshot: f7112977252d6ed0f2c3d48e4068a64352d2f6173ed72113503f8b83b10d61c0
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:55:40.785Z'
    finished_at: '2026-12-21T17:01:45.589Z'
    artifact_digest: ef084b9a1076f49019ffa67015eb2e9bd615601f6006a725558b2605ec63d360
    contract_hash: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
    binding_hash: c0732bac5d1eea3ffce582e75d886b67b5fccc1647b975969de2691e45e4b0e0
    fingerprint: 8053720a8ddf575a175ebcc6ec9a1ae4fe40218b787fcf29da84a8f9a01b1efb
    fingerprint_components:
      contract: 5e05da06132575b19e9a8140ed2545e8ff3cb0d0d1b2580f191cf534bdeaf005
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
    run_outcome: failed
    proof_results:
      - symbol_id: SYM-test-read-write-queue
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-goals
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-scheduling
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-engine-read-pool
        target: default
        outcome: failed
        binding: aggregate_run
        attempts:
          status: unavailable
    gaps:
      - symbol_id: SYM-test-read-write-queue
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-core-snapshot-duplicate-triples (failed), SYM-test-engine-read-goals (failed), SYM-test-engine-read-scheduling (failed), SYM-test-engine-read-pool (failed), SYM-test-conservative-requirement-proof-chain (failed)'
      - symbol_id: SYM-test-engine-read-goals
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-core-snapshot-duplicate-triples (failed), SYM-test-read-write-queue (failed), SYM-test-engine-read-scheduling (failed), SYM-test-engine-read-pool (failed), SYM-test-conservative-requirement-proof-chain (failed)'
      - symbol_id: SYM-test-engine-read-scheduling
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-core-snapshot-duplicate-triples (failed), SYM-test-read-write-queue (failed), SYM-test-engine-read-goals (failed), SYM-test-engine-read-pool (failed), SYM-test-conservative-requirement-proof-chain (failed)'
      - symbol_id: SYM-test-engine-read-pool
        target: default
        reason: 'run did not pass (outcome: failed, phase: execution); this obligation''s own result outcome is ''failed''; failing member result(s): SYM-test-core-snapshot-duplicate-triples (failed), SYM-test-read-write-queue (failed), SYM-test-engine-read-goals (failed), SYM-test-engine-read-scheduling (failed), SYM-test-conservative-requirement-proof-chain (failed)'
    kind: e2e
    evidence_level: tested
---
Proves that engine reads run side by side on a pool of Prolog connections and that a write runs alone.

## Context

Part of the concurrent Prolog engine step of the kibi check speed plan, approved by the maintainer on 2026-12-20.

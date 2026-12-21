---
title: hooks install sets the merge driver only to a command that runs and doctor reports one that does not
status: pending
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hooks-install-sets-merge-driver
      target: default
    - symbol_id: SYM-test-doctor-merge-driver-hint
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T00:06:11.041Z'
id: TEST-merge-driver-command-runs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f338410fc7264a1521e8cafe
    test_id: TEST-merge-driver-command-runs
    scope: end_to_end
    outcome: passed
    code_snapshot: a3073b96d8d77cab78f811d9d169d28758b8b8fe369e594e0b760343d1d11d49
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T08:27:44.896Z'
    finished_at: '2026-12-21T08:27:47.385Z'
    artifact_digest: 6140ffd4ad10061e82ca2979ba7ad5884546a9e96935fb36a8b91774eb2dfb7b
    contract_hash: eac541e5a95b53c98f000188cefc57c0df514b94afd19ded588afd7dca358de3
    binding_hash: c9e26c9c5796565af94d57767bfec3151908b9c13ed643fcca6c3bc50c0c0794
    fingerprint: 40b7443fed1e518bec0ddef2f2691a604913a921fe1c11cef4b965dc98d4b2a1
    fingerprint_components:
      contract: eac541e5a95b53c98f000188cefc57c0df514b94afd19ded588afd7dca358de3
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
      - symbol_id: SYM-test-hooks-install-sets-merge-driver
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-doctor-merge-driver-hint
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves that the merge driver is set only to a command that runs, that a member folder binary is used when the root has none, and that doctor reports a driver that does not run.
---
title: 'Consumer test: Conflict texts name the commit behind the code'
status: active
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-25T12:43:25.916Z'
id: TEST-conflict-texts-name-behaviour-commit
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-code-predates-record
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-28ac2875571f0b41201a1731
    test_id: TEST-conflict-texts-name-behaviour-commit
    scope: end_to_end
    outcome: passed
    code_snapshot: 97f6f41adffa2a0da5179763f2c698662e17e8cde7a3cc8d0bb5201eefd34e79
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T09:19:48.528Z'
    finished_at: '2026-12-28T09:30:20.471Z'
    artifact_digest: 2c2f6d6594d87ddafa040730ddcbb81caea761dcb5c6a388b1a1ff126c178f37
    contract_hash: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
    binding_hash: ab3b32b033e41125554880dbfb61d4f278d7285302a1476de2e1363f0c4ec489
    fingerprint: 044be96f8ab5bf6d2355e592f204c7529f9308670507155079df267eec3712d3
    fingerprint_components:
      contract: e6f59cbee2070f04bd8203e00e5d765bfca4a39d80a1171c59f8edc4da10ca69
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
      - symbol_id: SYM-test-code-predates-record
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/code-predates-record.test.ts, which builds a repository where the code was committed before the requirement was recorded and drives the CLI JSON routes. It would pass falsely if the record were committed with the code.

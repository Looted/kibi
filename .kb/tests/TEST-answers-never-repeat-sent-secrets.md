---
title: Refused writes, their retries and usage records show <redacted> for each secret, on MCP and the CLI JSON route
status: pending
priority: must
verification_scope: end_to_end
tags:
  - mcp
  - cli
  - agent-writes
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-answers-never-repeat-sent-secrets
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-26T02:38:37.749Z'
id: TEST-answers-never-repeat-sent-secrets
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f8297bd80ab11377136cf9a6
    test_id: TEST-answers-never-repeat-sent-secrets
    scope: end_to_end
    outcome: passed
    code_snapshot: cdbc0aa6f8a0c2781c7fa9e90e7c02ba29ea0d21201bc87d8b99c321d3c34ef0
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T11:31:24.909Z'
    finished_at: '2026-12-28T11:45:08.954Z'
    artifact_digest: d7d5599a2c60240d28fb54d3b410cf46d17495e0b80f4e0b88f17612c42dea18
    contract_hash: 45ab2193647abbffbccd9cc427e2f34f356ff8b909b291ba82507cfaec1ba484
    binding_hash: af010e1f13a1e3a3ab96a6ba4d1e71415494d83a6066bf400b482fbc1431da85
    fingerprint: d04edad3114e5bf6f82a798c2de5b142b55565826c93a56346ccff00abb2ac3f
    fingerprint_components:
      contract: 45ab2193647abbffbccd9cc427e2f34f356ff8b909b291ba82507cfaec1ba484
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
      - symbol_id: SYM-test-answers-never-repeat-sent-secrets
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/operations/secret-echo.test.ts sends each form of a secret into each place of each write operation; packages/mcp/tests/server/input-forms-consumer.test.ts runs a smaller set through the CLI JSON route and kibi-mcp.
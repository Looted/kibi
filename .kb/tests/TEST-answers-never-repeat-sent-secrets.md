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
    receipt_id: PR-eb83532f279cd3abfdfc8231
    test_id: TEST-answers-never-repeat-sent-secrets
    scope: end_to_end
    outcome: passed
    code_snapshot: 507a688a0f8264083b0cd68756bf54b79177a33256e81ad4b30da01666792782
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T19:00:31.033Z'
    finished_at: '2026-12-31T19:34:32.690Z'
    artifact_digest: c73a72f143c36655c1b2cd34d52af46305ab6cdc9d786bf3b955c595b7fff1a5
    contract_hash: 45ab2193647abbffbccd9cc427e2f34f356ff8b909b291ba82507cfaec1ba484
    binding_hash: 2a90807cd114ed868698d4b28ae98dcf8272a2e62282882ba3051905e633bf4b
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
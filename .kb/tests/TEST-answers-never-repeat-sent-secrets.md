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
    receipt_id: PR-80357cb984e32a08dc451971
    test_id: TEST-answers-never-repeat-sent-secrets
    scope: end_to_end
    outcome: passed
    code_snapshot: a2396c7af9873406225a9a3be0dd9154c27434f227be5f869114a08771520da9
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-31T23:25:22.741Z'
    finished_at: '2026-12-31T23:32:02.095Z'
    artifact_digest: 368145a882646903bfe8963d931bd8fd6b4b6e0ccd4abea34cf2ef5caed01292
    contract_hash: 45ab2193647abbffbccd9cc427e2f34f356ff8b909b291ba82507cfaec1ba484
    binding_hash: bdc10cf248298877ca4c36cc6c92dec473aa5e2c7434b479b5ba8e7ea882e4c8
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
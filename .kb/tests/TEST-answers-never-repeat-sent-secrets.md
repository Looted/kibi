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
    receipt_id: PR-691caedad3da85755baf5bbb
    test_id: TEST-answers-never-repeat-sent-secrets
    scope: end_to_end
    outcome: passed
    code_snapshot: d29b1c2cd209852bfd1a1fcfa71dcf3baf1ad0d1de3b0f147037147247da1d8f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-28T10:50:38.331Z'
    finished_at: '2026-12-28T11:17:32.930Z'
    artifact_digest: dd744b6d5167606ec1fe0df10f94434c9dbdfdd5f63a9bd9f651912ad7172ae6
    contract_hash: 45ab2193647abbffbccd9cc427e2f34f356ff8b909b291ba82507cfaec1ba484
    binding_hash: c7479a944d118cfa8994a61397063276937c47765d3bd93f681cc5f4ac0e952f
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
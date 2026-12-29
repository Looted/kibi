---
title: kb_upsert derives omitted fact keys, refuses mismatched ones and offers the corrected call
status: passing
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-29T09:35:40.846Z'
id: TEST-upsert-derives-fact-keys
type: test
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-write-ergonomics-pr1
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7e416ccc2950f57653de2f07
    test_id: TEST-upsert-derives-fact-keys
    scope: end_to_end
    outcome: passed
    code_snapshot: 44159ccaae09ffe4b2ea2d027a3b44109b19e6c26b579f9e60620f2611af13d3
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-29T16:58:56.247Z'
    finished_at: '2026-12-29T16:58:57.297Z'
    artifact_digest: 5c105946554a5d49f5df4693f017c2e0889bc3cdea36e843cfc55499d07e0787
    contract_hash: 6ffe9cd235276fe91473c518dffa647edfe1ab9e60d82ab70f3c859ea0e56171
    binding_hash: 77cbb34dacd7683fe22e1bd8afc4e02b5fbf91917f313efdd41dffc594c21228
    fingerprint: d4f7609ab00d8fad21918951201430955fbf3b0c49815d9d8e25f97623557fde
    fingerprint_components:
      contract: 6ffe9cd235276fe91473c518dffa647edfe1ab9e60d82ab70f3c859ea0e56171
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
      - symbol_id: SYM-test-write-ergonomics-pr1
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
packages/cli/tests/operations/write-ergonomics-pr1.test.ts, with packages/mcp/tests/server/refusal-retry-text.test.ts, checks that omitted claim_key and canonical_key are derived and reported in derivedFields, that mismatched sent keys are refused with a retry holding the derived key, that observation and meta facts stay keyless, how the retry rewrites mistyped fact values, reversed relationships and ungrounded modeled claims, and when a text-only MCP host gets the corrected call in the error text.
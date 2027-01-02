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
    receipt_id: PR-fd9297ec34b3e543711a090b
    test_id: TEST-upsert-derives-fact-keys
    scope: end_to_end
    outcome: passed
    code_snapshot: a028b7bf8a24ae1497dd20c2f42fbbe7238907f0d2b45654bf21563fee8b9b86
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T16:49:15.166Z'
    finished_at: '2027-01-01T17:49:27.029Z'
    artifact_digest: 38f1a9bbffa882eb746cb62e30a55068a5ff515d6622d20e0a095bfcc6d28e1c
    contract_hash: 6ffe9cd235276fe91473c518dffa647edfe1ab9e60d82ab70f3c859ea0e56171
    binding_hash: 7a23912c74a4c043b6e7647312407d32a33a9a0785122c39e69dceef44c20829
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
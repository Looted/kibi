---
title: Short MCP field description tests
status: passing
priority: must
tags:
  - mcp
  - skills
verification_scope: end_to_end
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-11-16T06:40:06.239Z'
id: TEST-mcp-short-field-descriptions
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-short-field-descriptions
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7d353811d000cab459e4df41
    test_id: TEST-mcp-short-field-descriptions
    scope: end_to_end
    outcome: passed
    code_snapshot: 54ebe14f0895752bbf9acd484f17174c3a6a1a550658b6aa356a075d5986d4b0
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-21T04:45:54.978Z'
    finished_at: '2026-12-21T04:46:51.545Z'
    artifact_digest: 4cc725af871895c7ef4faa94f440e9e0b95d11c46d2a84cc0bcb3125e027e1bb
    contract_hash: cf7fe8e335ef2c4d6f067e3b1b48a1df17e51c827bb29d889f40e794b6eb1915
    binding_hash: 6143a78587fcc7abaf8810d738246952098b0680ebd1dfa4d891946e2016f945
    fingerprint: 9e94eeb80e90485cc4baa597f8a1acf8dec88b1dfde4319f312113412e65b638
    fingerprint_components:
      contract: cf7fe8e335ef2c4d6f067e3b1b48a1df17e51c827bb29d889f40e794b6eb1915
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
      - symbol_id: SYM-test-mcp-short-field-descriptions
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Lists the tools of a running MCP server and checks that every description in every advertised input schema is at most 120 characters, and that the tools stay under their size budgets (packages/mcp/tests/server/tool-surface-consumer.test.ts). Unit tests check that a field's advertised description replaces its full one, that string-constant unions are advertised as enums, and that every catalog field stays within the limit (packages/cli/tests/operations/advertised-schema.test.ts). The field reference tests check that every shortened field is listed with its full description, and that the copy of resources/operation-fields.md in each kibi-usage skill mirror equals the reference generated from the catalog, so kb_skills serves current text (packages/cli/tests/operations/field-reference.test.ts).

A false pass would be a limit check that reads a hand-built schema instead of the tools/list answer, or a reference test that never compares the shipped file with the catalog.
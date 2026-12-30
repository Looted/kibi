---
title: MCP conditional input validation tests
status: passing
priority: must
tags:
  - mcp
  - validation
  - facts
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-mcp-conditional-input-validation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-10-07T12:27:20.575Z'
id: TEST-mcp-conditional-input-validation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b4a8f3e79446409180d53ac2
    test_id: TEST-mcp-conditional-input-validation
    scope: end_to_end
    outcome: passed
    code_snapshot: 99cee2ee5d1f87d4640d90461ab344cc983384fb6e3ac384c8aee586379b6aa3
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:46:37.996Z'
    finished_at: '2026-12-30T05:02:20.749Z'
    artifact_digest: 3c27e2f9b90f9855e529f1fcf6ee1531237dc60c78f622b6ca2687d044fc9d02
    contract_hash: 5936fd5180e00a78f915f92902ea8b609f574c90156203cb039533e695442c15
    binding_hash: 61d585ea00ef1bc5b0f83667530ceab148b80878f4d89b6018c936f8d52a540c
    fingerprint: 4456179b364efd933a87b8d664061df1e6c607c6c415a8d1b8e6ec0563411d5b
    fingerprint_components:
      contract: 5936fd5180e00a78f915f92902ea8b609f574c90156203cb039533e695442c15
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
      - symbol_id: SYM-test-mcp-conditional-input-validation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Converts the published kb_upsert inputSchema with the MCP converter and checks that observation, meta, subject, property_value and predicate facts with claim_text pass without claim_key, claim_key still requires claim_text, and the condition evaluator handles not, properties, enum, const, type, oneOf and boolean schemas (packages/mcp/tests/server/kb-upsert-claim-conditional.test.ts).

A false pass would be a test that builds its own schema instead of the published one; the suite reads the registered kb_upsert tool.
---
title: The packed MCP server runs without the CLI package installed
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/release-package-contract.test.ts
origin:
  kind: agent
  recorded_at: '2026-12-23T00:38:47.334Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-release-package-contract
      target: default
  success_policy: all_required_first_attempt
id: TEST-runtime-package-boundary-packed-mcp
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a768268e50208a1804cdc472
    test_id: TEST-runtime-package-boundary-packed-mcp
    scope: end_to_end
    outcome: passed
    code_snapshot: bb6c16df67ace090f92735e0a2e39458a97be1cca995ed67cddf8f60b78bfdfc
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T07:34:44.512Z'
    finished_at: '2027-01-01T07:46:39.137Z'
    artifact_digest: cdb8abd2e875bf88cded50bf91ed9b1508f964991f46f62e240a768bc8d21eb5
    contract_hash: 00728ebf10795ecaff5b8d4869fddfc4ec634a7c3fd1808e0e740582008b22ad
    binding_hash: f887839a7f4c76d6aaf8c435bb56b6de4bf0b1349bf14bb4df8c99c09f8e0cbf
    fingerprint: 6501445bb735f80ec0400e9a3b4673bea6862157b74a9cd4f5eee4e8f610a6de
    fingerprint_components:
      contract: 00728ebf10795ecaff5b8d4869fddfc4ec634a7c3fd1808e0e740582008b22ad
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
      - symbol_id: SYM-e2e-release-package-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs `documentation/tests/e2e/packed/release-package-contract.test.ts`: a consumer installs the packed `@getkibi/mcp` closure without `@getkibi/cli`, starts the launcher over stdio and gets an answer to a `kb_skills` call. The installed boundary check reports a module that imports `@getkibi/cli` and reports none in the installed server and runtime modules.
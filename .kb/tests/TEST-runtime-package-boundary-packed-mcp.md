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
    receipt_id: PR-c8d12b65116e4ee447668114
    test_id: TEST-runtime-package-boundary-packed-mcp
    scope: end_to_end
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:25:04.310Z'
    finished_at: '2026-12-31T17:55:37.296Z'
    artifact_digest: 906bb92f8e0578c34e27d038b235591942d8a7c562f1f8ade2251a2770543c7d
    contract_hash: 00728ebf10795ecaff5b8d4869fddfc4ec634a7c3fd1808e0e740582008b22ad
    binding_hash: 92c09d92ced5c5244d5a574f25e4354d94025ed195276e2a7c4a5def31818923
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
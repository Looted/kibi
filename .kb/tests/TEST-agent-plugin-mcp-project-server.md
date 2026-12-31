---
title: The built portable launcher, started in the plugin folder, starts the project's installed server
status: pending
priority: must
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-agent-plugin-mcp-project-server
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T09:33:33.481Z'
id: TEST-agent-plugin-mcp-project-server
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-48588b4c190b3a13e63532dc
    test_id: TEST-agent-plugin-mcp-project-server
    scope: end_to_end
    outcome: passed
    code_snapshot: ed6195e3bfe4370fa565153ab2285f45aee6866d063d54bf5cdb788035a52f9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T01:56:12.173Z'
    finished_at: '2026-12-31T02:30:13.720Z'
    artifact_digest: bbd2c39d31fe5bb47f4463977a8a2f4b8681d56cf10f8e58a0d9325ad41be4a5
    contract_hash: 89ad4ed06ed58a8b58908c931e18393c25e73aa3b37543dc07393ddb97bc7411
    binding_hash: 609a9184004f790e57f01543816e94f18c4f47fa5cb3a2841f140dabb91169f4
    fingerprint: a732c59bba8a69a9fdce3640869dc188cb794a57ebf791df85c6b550714e9bb3
    fingerprint_components:
      contract: 89ad4ed06ed58a8b58908c931e18393c25e73aa3b37543dc07393ddb97bc7411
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
      - symbol_id: SYM-test-agent-plugin-mcp-project-server
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Run with `bun test ./packages/cursor/tests/agent-plugin-mcp-launcher.test.ts`. The committed artifact is copied to a fresh folder and started there as a client does: with a Kibi workspace that has @getkibi/mcp installed, the answer to initialize comes from that installed server in the workspace; neither built launcher file names npx or a package download.
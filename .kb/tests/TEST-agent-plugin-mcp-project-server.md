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
    receipt_id: PR-5c103acde0fd44778d33920c
    test_id: TEST-agent-plugin-mcp-project-server
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 89ad4ed06ed58a8b58908c931e18393c25e73aa3b37543dc07393ddb97bc7411
    binding_hash: 4a6420389c5bbfe146380133999f479ab35ae23ff426b330e740ed546e314040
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
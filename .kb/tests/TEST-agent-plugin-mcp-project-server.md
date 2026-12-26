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
    receipt_id: PR-f5b81e688d5ba5327bbd43e6
    test_id: TEST-agent-plugin-mcp-project-server
    scope: end_to_end
    outcome: passed
    code_snapshot: 06cf6dabfb6a1f6ef063eb675c276b34b3c221cc99b297565698032c098b1d14
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T13:29:43.558Z'
    finished_at: '2026-12-25T13:29:43.881Z'
    artifact_digest: 522ba5be83005c12c5fc1e822d234e8140d177770aed5e1c89bb1d3330c250f3
    contract_hash: 89ad4ed06ed58a8b58908c931e18393c25e73aa3b37543dc07393ddb97bc7411
    binding_hash: ae1d704b019916dec76b28b68e876adb71840e1f70bd540e67e526bfa812860c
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
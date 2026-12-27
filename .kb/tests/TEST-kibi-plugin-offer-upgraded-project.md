---
title: A set-up project hears which plugins fit it, once per release
status: pending
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-plugin-offer-upgraded-project
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-25T01:11:39.653Z'
id: TEST-kibi-plugin-offer-upgraded-project
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bdda04fff649763964e37816
    test_id: TEST-kibi-plugin-offer-upgraded-project
    scope: end_to_end
    outcome: passed
    code_snapshot: b0a09296d6d3959b039cf787d8ce1287fdda0967b5872d84ee752da9db427acb
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-26T08:33:14.144Z'
    finished_at: '2026-12-26T08:33:35.262Z'
    artifact_digest: 3ce1411765f95f256cd05faaa12419466a958af2b9e4503cfde302a8ae17aac2
    contract_hash: da10e08a0c2ab5d39322e55fe499a59a099444fe5915ab1deb92dd85af309a3d
    binding_hash: 889825b002cf8da0c12af6ec10cbaef0effc339b0b624b65a645cad6cb8aef18
    fingerprint: 15755d341b494db1bab63b44ae2131b96ceed1a0404f089de0a9a36e5d6172fc
    fingerprint_components:
      contract: da10e08a0c2ab5d39322e55fe499a59a099444fe5915ab1deb92dd85af309a3d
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
      - symbol_id: SYM-test-kibi-plugin-offer-upgraded-project
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs packages/cli/tests/consumer/plugin-offer-upgraded-project.test.ts: kibi status, kibi doctor, a host session-start hook and MCP initialize in a consumer workspace.

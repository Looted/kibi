---
title: An agent host shall pass the workspace to Kibi tools as workspaceRoot, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-agent-workspace-argument
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-agent-core-KIBI_WORKSPACE_ARGUMENT
  proves:
    - CLAIM-23571A7EFB6D98E2
origin:
  kind: agent
  recorded_at: '2026-10-29T16:34:18.205Z'
id: TEST-proof-agent-workspace-argument
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1cd2311b502ae6f162a885ff
    test_id: TEST-proof-agent-workspace-argument
    scope: unit
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:21:24.852Z'
    finished_at: '2026-12-31T21:53:31.444Z'
    artifact_digest: f9d59bd37f37fb31ced8889b553c37b23ce6b1db0c284f08a1f32768bf210592
    contract_hash: 6d1c226fd23ea294a28d48e476243e8b612f8f270e55bc208459cc36102d0194
    binding_hash: 71949f22b52689c75204973966921b23f630244ebd66a54543c00e7a5a8e7966
    fingerprint: fd5b12a43b41aaf48184a269aedcd176fbe383b516d70608397de3a61130de14
    fingerprint_components:
      contract: 6d1c226fd23ea294a28d48e476243e8b612f8f270e55bc208459cc36102d0194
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
      - symbol_id: SYM-proof-agent-workspace-argument
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-agent-workspace-argument
      pattern:
        symbol_id: SYM-agent-core-KIBI_WORKSPACE_ARGUMENT
        type: string
        value: workspaceRoot
    certificate_digest: 82d850dd58347568b2b1c3945f75b583a1769c846858c34f3ab776b482a574e2
    claim_bindings:
      - claim_key: CLAIM-23571A7EFB6D98E2
        requirement_id: REQ-agent-workspace-opt-in-keys
        fact_id: FACT-agent-workspace-argument
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: workspaceRoot
---
Proves that an agent host shall pass the workspace to Kibi tools as workspaceRoot, against the code Kibi reads at ingest.
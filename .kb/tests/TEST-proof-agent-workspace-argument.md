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
    receipt_id: PR-60792b1a03872693b2441b58
    test_id: TEST-proof-agent-workspace-argument
    scope: unit
    outcome: passed
    code_snapshot: ed0e56098e6ed8ea2fb7092e8b1e7e56bf9207162795f0e3b9a2ddb91a4ae4ec
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T02:06:58.086Z'
    finished_at: '2026-12-26T02:07:18.806Z'
    artifact_digest: c051537e8c3d680d264bf0f87315174751073ef2d141604c5909353fa7c669ae
    contract_hash: 6d1c226fd23ea294a28d48e476243e8b612f8f270e55bc208459cc36102d0194
    binding_hash: 8580617db0ad1924f505b82d89d6440cb5424e220f49dac69474a63b87c75c3b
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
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
    receipt_id: PR-4b7fffecae5168a5405204aa
    test_id: TEST-proof-agent-workspace-argument
    scope: unit
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:41.371Z'
    finished_at: '2026-12-29T19:08:33.845Z'
    artifact_digest: e6296982e8ac385d6b52f4a87423b39d64ebb783373456ed9113dd6cb1ef5926
    contract_hash: 6d1c226fd23ea294a28d48e476243e8b612f8f270e55bc208459cc36102d0194
    binding_hash: b941777b9231d8e2152091f0d7fedcb6c8151267c00b511d2073ecd121d680c1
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
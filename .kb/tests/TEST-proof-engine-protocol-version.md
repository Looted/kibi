---
title: The engine protocol version shall be 1, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-engine-protocol-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-cli-engine-protocol-version
  proves:
    - CLAIM-C5EC0AC1175F7801
origin:
  kind: agent
  recorded_at: '2026-10-28T19:03:48.355Z'
id: TEST-proof-engine-protocol-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2cae6f8d683ae7c9f45be0c8
    test_id: TEST-proof-engine-protocol-version
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: 0c7ba591d136de2d5e3af33ff033a7de3dea68952a093a8563a1974360b2b3b0
    binding_hash: 2a5eb569dd37e85d28dffaacb55a960cf9d74fefea1a5c12b85135522de1e84c
    fingerprint: b857934871ea2701f1b5c3ed3b9e0cda1381b76577a7225353eb7476656949ff
    fingerprint_components:
      contract: 0c7ba591d136de2d5e3af33ff033a7de3dea68952a093a8563a1974360b2b3b0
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
      - symbol_id: SYM-proof-engine-protocol-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-engine-protocol-version
      variable: protocol_version
      value_type: int
      assumptions:
        - operator: eq
          value: 1
      claim:
        operator: eq
        value: 1
    certificate_digest: 1806581d125553d7161831bf9c5828d84227740149c7b702e94a1893b89b4e0d
    claim_bindings:
      - claim_key: CLAIM-C5EC0AC1175F7801
        requirement_id: REQ-engine-protocol-settings
        fact_id: FACT-engine-protocol-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1
          value_type: int
          variable: protocol_version
---
Proves that the engine protocol version shall be 1, against the code Kibi reads at ingest.
---
title: The ci-integration job of the Kibi CI workflow shall set KIBI_SWIPL to system, by a source proof
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-ci-integration-system-swipl
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: yaml
    file: .github/workflows/ci.yml
    path: jobs.ci-integration.env.KIBI_SWIPL
  proves:
    - CLAIM-DF4E3136C1465174
origin:
  kind: agent
  recorded_at: '2026-10-28T10:37:16.859Z'
id: TEST-proof-ci-integration-system-swipl
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-60ccfa568670691efb0c14aa
    test_id: TEST-proof-ci-integration-system-swipl
    scope: unit
    outcome: passed
    code_snapshot: e73062dfb2ef9aec096c213440636ab1e1a68a76c623a8c3d2c20b0b11de5ad6
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T04:46:19.693Z'
    finished_at: '2026-12-25T05:08:04.930Z'
    artifact_digest: 8a67ca748043080bb394bb45e5c50507b64798f75e91cc5eadb3a8c43a09b4b3
    contract_hash: dbae5db5b2b78f4718965150a2b9aa811166046251891e39c014b511c8d36a46
    binding_hash: a1ffb4cd8bab604c59efc8acaebc70a43dd64c45453ad5074633d0a3daebebcc
    fingerprint: 87546f0cc516a64c3a4ff893cc9b8a02e89b9da166690b54e9c973307cad9434
    fingerprint_components:
      contract: dbae5db5b2b78f4718965150a2b9aa811166046251891e39c014b511c8d36a46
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
      - symbol_id: SYM-proof-ci-integration-system-swipl
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: source
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: source
      test_id: TEST-proof-ci-integration-system-swipl
      source:
        reader: yaml
        file: .github/workflows/ci.yml
        path: jobs.ci-integration.env.KIBI_SWIPL
      model:
        members:
          - system
    certificate_digest: 2cd272299baf87505acc51bb4b839a783660248c9596751c1a4d3c05cfa556b1
    claim_bindings:
      - claim_key: CLAIM-DF4E3136C1465174
        requirement_id: REQ-prolog-ci-system-swipl-job
        fact_id: FACT-ci-integration-system-swipl
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - system
          operator: eq
---
Proves that the ci-integration job of the Kibi CI workflow shall set KIBI_SWIPL to system, against the file Kibi reads at ingest.
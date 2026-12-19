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
    receipt_id: PR-f2e53886d52fd6c01504fb4b
    test_id: TEST-proof-ci-integration-system-swipl
    scope: unit
    outcome: passed
    code_snapshot: ed7f14a1903a1f90dc0e8c4d49d907e7ddf9eb45ab935477578cce39920baf19
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T00:36:38.873Z'
    finished_at: '2026-12-19T00:36:39.070Z'
    artifact_digest: 618a0543ae1c694d09543bcf59d67c5b79bb128ba02bb01ee6a1da267ca88e2d
    contract_hash: dbae5db5b2b78f4718965150a2b9aa811166046251891e39c014b511c8d36a46
    binding_hash: 409df537d608376f16b71b29b977a6d98111b9295976fc6ec849c8472342471e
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
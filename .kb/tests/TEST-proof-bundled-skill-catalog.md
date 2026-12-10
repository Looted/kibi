---
title: 'Source proof: the canonical Kibi skill set is exactly the seven bundled skills'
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
    - symbol_id: SYM-proof-bundled-skill-catalog
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: glob
    pattern: packages/cli/src/public/skills/*/SKILL.md
    capture: true
  proves:
    - CLAIM-37BA35FF6FA44A96
origin:
  kind: agent
  recorded_at: '2026-11-03T10:48:37.121Z'
id: TEST-proof-bundled-skill-catalog
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d6c556682636a349e4626bd6
    test_id: TEST-proof-bundled-skill-catalog
    scope: unit
    outcome: passed
    code_snapshot: 2bc97b12e9d01a44e918c311f070f56100e363a559878c842137f11289060215
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T04:49:59.434Z'
    finished_at: '2026-12-10T05:07:52.455Z'
    artifact_digest: 5eca9aedb1d7af2ba2ff2ed42272ed9507895dccc59c0960e67b8123ed463651
    contract_hash: cf2a6810c9bc560df214ad492a2e00f0285bc94f66fdf18389140e72efd05930
    binding_hash: cad7e266ca8540377c04ffd7268f1c3c00c6975f84465464b3e6422e7268214e
    fingerprint: 5c44b09789e7bafbe8b44c6981170230675318d446fe4137897ad59d456bf730
    fingerprint_components:
      contract: cf2a6810c9bc560df214ad492a2e00f0285bc94f66fdf18389140e72efd05930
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
      - symbol_id: SYM-proof-bundled-skill-catalog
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
      test_id: TEST-proof-bundled-skill-catalog
      source:
        reader: glob
        pattern: packages/cli/src/public/skills/*/SKILL.md
        capture: true
      model:
        members:
          - kibi-bootstrap
          - kibi-commit-review
          - kibi-decisions
          - kibi-freshness
          - kibi-provable-code
          - kibi-traceability
          - kibi-usage
    certificate_digest: 97b82b3c8ce1d0f635d0487fdee3f857ea7959c420d1c729c5ef554359d38799
    claim_bindings:
      - claim_key: CLAIM-37BA35FF6FA44A96
        requirement_id: REQ-kibi-bundled-skill-catalog
        fact_id: FACT-kibi-bundled-skill-catalog
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - kibi-bootstrap
            - kibi-commit-review
            - kibi-decisions
            - kibi-freshness
            - kibi-provable-code
            - kibi-traceability
            - kibi-usage
          operator: eq
---
Proves that the canonical skill folders the CLI ships are exactly the seven named skills, against the folders Kibi reads at ingest.
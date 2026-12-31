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
    receipt_id: PR-ebda15c4f278c00cff47b69e
    test_id: TEST-proof-bundled-skill-catalog
    scope: unit
    outcome: passed
    code_snapshot: 8c1f7a80ea15f4b6aa0cf7b27127ca34e78b627da532fd1f2c5952736045acb4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T22:08:00.753Z'
    finished_at: '2026-12-30T23:03:26.112Z'
    artifact_digest: ef24549fe00f1899dc82cf57f6b971af39e990a87b66fec4ef718d0a69d94190
    contract_hash: cf2a6810c9bc560df214ad492a2e00f0285bc94f66fdf18389140e72efd05930
    binding_hash: 06d7e1a17dd1f02772c7fd56ba8294894e1bf55765857057806f4e6d54241296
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
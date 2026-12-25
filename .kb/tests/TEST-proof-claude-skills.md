---
title: 'Source proof: kibi-claude bundles the Kibi skills'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:43:37.379Z'
id: TEST-proof-claude-skills
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-claude-skills
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: glob
    pattern: packages/claude/skills/*/SKILL.md
    capture: true
  proves:
    - CLAIM-356FB1F64A34B134
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5b8de2b4dfaff7f476cb5135
    test_id: TEST-proof-claude-skills
    scope: unit
    outcome: passed
    code_snapshot: efff91d483253856adb79cff64ded835013ea4975677bfffddc8a0f2356a5147
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T19:15:02.038Z'
    finished_at: '2026-12-25T19:15:16.550Z'
    artifact_digest: 67f257568c2e32374a7d4d8ca4199f41b9862f220dba8ffff83ccac4cd62a64b
    contract_hash: 40c835539a953fdbd23c4de684c81dd4d28a6f6f5590710c44ec8b6d06636671
    binding_hash: 24e512596cf8cdbbc0d1a097473f642f9eeec4ce6b23825c355b85cc4eac61e2
    fingerprint: 143a3addd3eee08d39aa3e5341a5a1c093e7c3b4da07e8b737d6788e3d9c4d43
    fingerprint_components:
      contract: 40c835539a953fdbd23c4de684c81dd4d28a6f6f5590710c44ec8b6d06636671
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
      - symbol_id: SYM-proof-claude-skills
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
      test_id: TEST-proof-claude-skills
      source:
        reader: glob
        pattern: packages/claude/skills/*/SKILL.md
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
    certificate_digest: 9278be8e606335c618e3dcb4b50b09d6748507a6da0f5e94d3a9bd828c97c663
    claim_bindings:
      - claim_key: CLAIM-356FB1F64A34B134
        requirement_id: REQ-claude-plugin-package
        fact_id: FACT-claude-bundled-skills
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
Globs packages/claude/skills/*/SKILL.md and checks the six skill names are present.
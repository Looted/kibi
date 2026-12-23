---
title: 'Source proof: kibi-claude publishes its plugin parts'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:43:27.241Z'
id: TEST-proof-claude-published-parts
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-claude-published-parts
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/claude/package.json
    path: /files
    select: items
  proves:
    - CLAIM-1C2FDAB0B06F6128
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-cdd244fa28e5f30366347ee3
    test_id: TEST-proof-claude-published-parts
    scope: unit
    outcome: passed
    code_snapshot: 3c6f7a067e2ab0504cd50a436afc932996f0113c1d34c22543841216caf9cbb4
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T04:45:40.762Z'
    finished_at: '2026-12-23T05:00:42.571Z'
    artifact_digest: 5c21ff4846703d63d2865f3a37c6f5b5466a2cf198c28725dcfb2d6e20cdc427
    contract_hash: b889d653f467e75ae9bf59976c84a3039640b2154448329b8e76a458017fac2d
    binding_hash: 5e59905a13eaaec87d01ffbb8db5608fb366d1656e62afb2d25182e2cc087a49
    fingerprint: 945cabdffcd6d70312a3e954a95a5f05556d8014f9b88b3e2374cbf65fd61b18
    fingerprint_components:
      contract: b889d653f467e75ae9bf59976c84a3039640b2154448329b8e76a458017fac2d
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
      - symbol_id: SYM-proof-claude-published-parts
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
      test_id: TEST-proof-claude-published-parts
      source:
        reader: json
        file: packages/claude/package.json
        path: /files
        select: items
      model:
        members:
          - .claude-plugin
          - .mcp.json
          - CHANGELOG.md
          - LICENSE
          - README.md
          - SECURITY.md
          - assets
          - commands
          - dist
          - hooks
          - lib
          - skills
        sequence:
          - .claude-plugin
          - .mcp.json
          - assets
          - commands
          - hooks
          - lib
          - skills
          - dist
          - README.md
          - CHANGELOG.md
          - LICENSE
          - SECURITY.md
    certificate_digest: df1d9ade1c899881063855b81d24501a0fdc88fcb95945708c5e81282437db30
    claim_bindings:
      - claim_key: CLAIM-1C2FDAB0B06F6128
        requirement_id: REQ-claude-plugin-package
        fact_id: FACT-claude-package-published-parts
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - .claude-plugin
            - .mcp.json
            - hooks
            - lib
            - skills
          operator: includes
---
Reads the files list of packages/claude/package.json and checks it includes every plugin part.
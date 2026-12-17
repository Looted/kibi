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
    receipt_id: PR-c5f5ca33ddc189debc0840a0
    test_id: TEST-proof-claude-published-parts
    scope: unit
    outcome: passed
    code_snapshot: 05e208990f12ac6041dbca3cd08ad1014f3609983b624d65c3152cf7bcf3f0ed
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T23:04:29.687Z'
    finished_at: '2026-12-17T23:27:08.823Z'
    artifact_digest: 7317e35e9e88524b824f899351ec717d1674c9fe03b72a9d7ae23c65f48316a6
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
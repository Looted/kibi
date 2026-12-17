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
    - CLAIM-C3823F88987EFA0A
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-04d0158f0985b4da3c326269
    test_id: TEST-proof-claude-published-parts
    scope: unit
    outcome: passed
    code_snapshot: 7b136ee8c1d7cdc12fe1249e62593b356f1cb71360348b222bed836417d75fca
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T16:36:28.383Z'
    finished_at: '2026-12-17T16:59:48.816Z'
    artifact_digest: 4daa88a25244050d86673efe15f1c8b0427592c2e25b9f43c1721690c6542e41
    contract_hash: 477809eead8721206575139bbf6e79c88190e6c4164ad0769dae276740919545
    binding_hash: eca605a7cf0a0596e05f19f943a888d9e5449f4b39acbeb8fa97cbb8c89d27bb
    fingerprint: 22f89ba9717627f5869f842e2e3d0f70489ac6032459565f4ded2e942c8cf11d
    fingerprint_components:
      contract: 477809eead8721206575139bbf6e79c88190e6c4164ad0769dae276740919545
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
          - bin
          - commands
          - dist
          - hooks
          - skills
        sequence:
          - .claude-plugin
          - .mcp.json
          - assets
          - bin
          - commands
          - hooks
          - skills
          - dist
          - README.md
          - CHANGELOG.md
          - LICENSE
          - SECURITY.md
    certificate_digest: 4a6c5ae89a6e4b47ed5dabbb47f916a248520815f67c5c066630578eaba3361a
    claim_bindings:
      - claim_key: CLAIM-C3823F88987EFA0A
        requirement_id: REQ-claude-plugin-package
        fact_id: FACT-claude-package-published-parts
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - .claude-plugin
            - .mcp.json
            - bin
            - hooks
            - skills
          operator: includes
---
Reads the files list of packages/claude/package.json and checks it includes every plugin part.
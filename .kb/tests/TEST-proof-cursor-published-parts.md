---
title: 'Source proof: kibi-cursor publishes its plugin parts'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:52:30.355Z'
id: TEST-proof-cursor-published-parts
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-published-parts
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/package.json
    path: /files
    select: items
  proves:
    - CLAIM-59F0EF488D027724
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4bd71ddbd45a779ae4c6f41e
    test_id: TEST-proof-cursor-published-parts
    scope: unit
    outcome: passed
    code_snapshot: 8e859bd8576327809412be6b35616195677864c7c0d954ff7114e710568cb40a
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T06:25:06.223Z'
    finished_at: '2026-12-22T06:26:48.885Z'
    artifact_digest: 3a6cffd3e4eefb4d69e1432b98034fcff709fdc59af9f836217597b6208eee50
    contract_hash: e436a9b24884727d534b9779a307d35d9541ea97405419d811f0d12f5d5c1314
    binding_hash: f5e59d2bb1d09d1ba48f88a4b01e2cfc2edc478c93283dae19b991c0a187332b
    fingerprint: 52ca0b3f9efe16dc1a89853eaba1b40a8c15978fc1c6280ebb692cde83a30e76
    fingerprint_components:
      contract: e436a9b24884727d534b9779a307d35d9541ea97405419d811f0d12f5d5c1314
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
      - symbol_id: SYM-proof-cursor-published-parts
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
      test_id: TEST-proof-cursor-published-parts
      source:
        reader: json
        file: packages/cursor/package.json
        path: /files
        select: items
      model:
        members:
          - .cursor-plugin
          - CHANGELOG.md
          - LICENSE
          - agent-plugin
          - assets
          - bin
          - commands
          - dist
          - hooks
          - mcp.json
          - rules
          - skills
        sequence:
          - .cursor-plugin
          - assets
          - mcp.json
          - bin
          - hooks
          - skills
          - rules
          - commands
          - agent-plugin
          - dist
          - CHANGELOG.md
          - LICENSE
    certificate_digest: a92ab79196b16aeb1091d88efd38786be222cb4606e9bc5bfe3d676c32b0d6cf
    claim_bindings:
      - claim_key: CLAIM-59F0EF488D027724
        requirement_id: REQ-cursor-plugin-package
        fact_id: FACT-cursor-package-published-parts
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - .cursor-plugin
            - bin
            - commands
            - hooks
            - mcp.json
            - rules
            - skills
          operator: includes
---
Reads the files list of packages/cursor/package.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.

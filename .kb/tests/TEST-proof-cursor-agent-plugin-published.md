---
title: 'Source proof: kibi-cursor publishes the Agent Plugin artifact'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:57:06.974Z'
id: TEST-proof-cursor-agent-plugin-published
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-agent-plugin-published
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/package.json
    path: /files
    select: items
  proves:
    - CLAIM-E598B71811986145
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1c5adfb32b9943b7707451aa
    test_id: TEST-proof-cursor-agent-plugin-published
    scope: unit
    outcome: passed
    code_snapshot: 8e859bd8576327809412be6b35616195677864c7c0d954ff7114e710568cb40a
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-22T06:25:06.223Z'
    finished_at: '2026-12-22T06:26:48.885Z'
    artifact_digest: 3a6cffd3e4eefb4d69e1432b98034fcff709fdc59af9f836217597b6208eee50
    contract_hash: 2ebb4160c0d882beef962ea8657282d898936f2be0e65c483d05fedf60838e3b
    binding_hash: 9f745194a0d0de67a489e891d09f761f6905fa04fa6179e64857b16899dc6b7a
    fingerprint: b058fbdc092aeb52683bac781954be5166e7e3803e1d5a9bd8ae6b3c750bc8a9
    fingerprint_components:
      contract: 2ebb4160c0d882beef962ea8657282d898936f2be0e65c483d05fedf60838e3b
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
      - symbol_id: SYM-proof-cursor-agent-plugin-published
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
      test_id: TEST-proof-cursor-agent-plugin-published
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
    certificate_digest: fe2153758875c73b1d29b9c9ca1d8003b580bb7852d68f40b920c578bf56ccda
    claim_bindings:
      - claim_key: CLAIM-E598B71811986145
        requirement_id: REQ-cursor-agent-plugin-package
        fact_id: FACT-cursor-publishes-agent-plugin
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - .cursor-plugin
            - agent-plugin
          operator: includes
---
Reads the files list of packages/cursor/package.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.

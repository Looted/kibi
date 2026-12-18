---
title: 'Source proof: the kibi-cursor manifest declares its plugin parts'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:52:40.599Z'
id: TEST-proof-cursor-manifest-fields
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-manifest-fields
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/.cursor-plugin/plugin.json
    path: ''
    select: keys
  proves:
    - CLAIM-F7A928E9B3D62DB3
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d2e3f0c02d93d3d9d6968741
    test_id: TEST-proof-cursor-manifest-fields
    scope: unit
    outcome: passed
    code_snapshot: ebf9f7acb19d2adbf0b793438f6fbd971fffca30d227c182549f845486d3051b
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-18T04:46:12.072Z'
    finished_at: '2026-12-18T04:49:10.339Z'
    artifact_digest: 039fe24af39f2ea97913a73271929647b876abcf35a1715a316458201ddce86d
    contract_hash: 6f991f83b95fa76e8cf0adf1946f4663704829a94b7509e88e90f90ec00f6827
    binding_hash: 8456335b8e3ec875b86b0009efdb47e9e20790e8ca573c0f92f57379f3490597
    fingerprint: c848d0e00d662cc3d6354ef53bc75df53649050d4db5dfca707f9e01ccbc99bd
    fingerprint_components:
      contract: 6f991f83b95fa76e8cf0adf1946f4663704829a94b7509e88e90f90ec00f6827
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
      - symbol_id: SYM-proof-cursor-manifest-fields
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
      test_id: TEST-proof-cursor-manifest-fields
      source:
        reader: json
        file: packages/cursor/.cursor-plugin/plugin.json
        path: ''
        select: keys
      model:
        members:
          - author
          - commands
          - description
          - displayName
          - homepage
          - hooks
          - keywords
          - license
          - logo
          - mcpServers
          - name
          - repository
          - rules
          - skills
          - version
    certificate_digest: 0bce2c324c6a5a8b876ababe7225516b9c479a1521ea76c522b1360784d499ee
    claim_bindings:
      - claim_key: CLAIM-F7A928E9B3D62DB3
        requirement_id: REQ-cursor-plugin-package
        fact_id: FACT-cursor-manifest-declares-plugin-parts
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - commands
            - hooks
            - mcpServers
            - rules
            - skills
          operator: includes
---
Reads the top-level fields of packages/cursor/.cursor-plugin/plugin.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.

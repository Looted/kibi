---
title: 'Source proof: the portable plugin.json uses only schema fields'
status: passing
tags:
  - proof
  - certificate
  - source
verification_scope: unit
verification_perspective: internal
origin:
  kind: agent
  recorded_at: '2026-10-27T07:57:28.289Z'
id: TEST-proof-cursor-agent-plugin-plugin-fields
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-cursor-agent-plugin-plugin-fields
      target: default
  success_policy: all_required_first_attempt
  kind: source
  source:
    reader: json
    file: packages/cursor/agent-plugin/plugin.json
    path: ''
    select: keys
  proves:
    - CLAIM-C7B0F78EAB07CB58
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-7f09d97a5ca1361f3852b318
    test_id: TEST-proof-cursor-agent-plugin-plugin-fields
    scope: unit
    outcome: passed
    code_snapshot: 57b80fe0b8e3c58ad04b41e8c0c438236eaad9baef427dc72433e28e536f5339
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T17:39:53.557Z'
    finished_at: '2026-12-29T18:31:42.167Z'
    artifact_digest: a685246170d2dec75791a870472abe08668aa300937c5c3d8a92b3698d86f7de
    contract_hash: 2c1584204043b99489006a00d5d93bc4a613c8dfb6611ef959eddb146075b645
    binding_hash: 12b33b1c87e0af49106b6477e10cb3378170793768eac05646fa80ed177ebed4
    fingerprint: 02c9dac7bb05cee21acb265a46ba785f6092018bbfe373a057dd7706b44a8310
    fingerprint_components:
      contract: 2c1584204043b99489006a00d5d93bc4a613c8dfb6611ef959eddb146075b645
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
      - symbol_id: SYM-proof-cursor-agent-plugin-plugin-fields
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
      test_id: TEST-proof-cursor-agent-plugin-plugin-fields
      source:
        reader: json
        file: packages/cursor/agent-plugin/plugin.json
        path: ''
        select: keys
      model:
        members:
          - $schema
          - author
          - description
          - homepage
          - keywords
          - license
          - name
          - repository
          - version
    certificate_digest: cf8e9e2ba78244337c7f43e616f5c01844d9480a5728fa842b791f5560bb1b41
    claim_bindings:
      - claim_key: CLAIM-C7B0F78EAB07CB58
        requirement_id: REQ-cursor-agent-plugin-package-v2
        fact_id: FACT-agent-plugin-manifest-fields-a669dc88
        binding: derived
        scope: source
        obligation:
          kind: set_relation
          members:
            - $schema
            - author
            - description
            - extensions
            - homepage
            - keywords
            - license
            - name
            - repository
            - version
          operator: subset_of
---
Reads the top-level fields of packages/cursor/agent-plugin/plugin.json. Kibi re-reads the same file when it ingests the certificate, so the claim stays proved only while the file still matches.

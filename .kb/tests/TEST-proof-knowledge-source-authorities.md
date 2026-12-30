---
title: A knowledge source authority shall be authoritative, supporting or stale, by an exhaustive proof
status: passing
tags:
  - proof
  - certificate
  - exhaustive
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-knowledge-source-authorities
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-kibi-bootstrap-cli-src-operations-bootstrap-types-knowledge-source-authorities
  proves:
    - CLAIM-C8F9C5974CCDF2C1
origin:
  kind: agent
  recorded_at: '2026-10-28T19:19:38.920Z'
id: TEST-proof-knowledge-source-authorities
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-01b7761b20111c18051b29ef
    test_id: TEST-proof-knowledge-source-authorities
    scope: unit
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:42.500Z'
    finished_at: '2026-12-30T04:50:52.804Z'
    artifact_digest: 118c5414b44b3121b01fdb014a858bd863858f8a9c367d0f1e76c01c44bfc310
    contract_hash: 2ea86f58ce5b9169a2de0620910fe0d447d89f9ff7f9157efb2b14dbe326620c
    binding_hash: b67b6d34e30e5341fd0954e02d94a4a112251ded8c78e774db913ace48daf62d
    fingerprint: acaf7431087894b5c343ff08708296b1338d8c06f207dd76f42d2c756b53d30c
    fingerprint_components:
      contract: 2ea86f58ce5b9169a2de0620910fe0d447d89f9ff7f9157efb2b14dbe326620c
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
      - symbol_id: SYM-proof-knowledge-source-authorities
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: exhaustive
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: exhaustive
      test_id: TEST-proof-knowledge-source-authorities
      domain:
        symbol_id: SYM-kibi-bootstrap-cli-src-operations-bootstrap-types-knowledge-source-authorities
        members:
          - authoritative
          - supporting
          - stale
      results:
        - member: authoritative
          outcome: passed
        - member: supporting
          outcome: passed
        - member: stale
          outcome: passed
    certificate_digest: 9d817fae0d5614527e7c4a8be937989f5cfa5cbe49eb7a21f50c39faed78e378
    claim_bindings:
      - claim_key: CLAIM-C8F9C5974CCDF2C1
        requirement_id: REQ-kibi-knowledge-source-vocabulary
        fact_id: FACT-knowledge-source-authorities
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - authoritative
            - stale
            - supporting
---
Proves that a knowledge source authority shall be authoritative, supporting or stale, against the code Kibi reads at ingest.
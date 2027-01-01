---
title: Proof runs shall be stored under .kb/proof/runs, by a regex proof
status: passing
tags:
  - proof
  - certificate
  - regex
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-proof-runs-dir
      target: default
  success_policy: all_required_first_attempt
  kind: regex
  pattern_source:
    symbol_id: SYM-proof-runs-dir
  proves:
    - CLAIM-0432EB217242A518
origin:
  kind: agent
  recorded_at: '2026-10-28T17:49:48.629Z'
id: TEST-proof-proof-runs-dir
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-ff73edca394bcc8160ab88ef
    test_id: TEST-proof-proof-runs-dir
    scope: unit
    outcome: passed
    code_snapshot: 8658e9a17c1b168943f075cae383cf91df0d35961cf088dbe73fd6e4063de544
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T05:36:48.226Z'
    finished_at: '2027-01-01T05:53:59.818Z'
    artifact_digest: 39dd667c6ab0c8aaa5ca9c8ba9ab74bf67ed66f2c038f4ea33abaf974c820a02
    contract_hash: f283d3f0c3e4a17c3b15a928092f5ca616957618b584320e14700b21ed5ee5db
    binding_hash: 9d3b6ed38e8cb07f67e21458ca475b61088580b2299f6f20e7884ae4ac2e2b23
    fingerprint: 0a3c562b733e76094da88c04142560c20c5f7ef8746dffcfbeb725d3398f1d78
    fingerprint_components:
      contract: f283d3f0c3e4a17c3b15a928092f5ca616957618b584320e14700b21ed5ee5db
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
      - symbol_id: SYM-proof-proof-runs-dir
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: regex
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: regex
      test_id: TEST-proof-proof-runs-dir
      pattern:
        symbol_id: SYM-proof-runs-dir
        type: string
        value: .kb/proof/runs
    certificate_digest: 62cb3818daa60f4eef17587cf2cd33882fcac43243e31d0abb9832c24752a2ad
    claim_bindings:
      - claim_key: CLAIM-0432EB217242A518
        requirement_id: REQ-kibi-proof-producers-and-storage
        fact_id: FACT-proof-runs-dir
        binding: derived
        scope: code
        obligation:
          kind: string_constraint
          operator: eq
          polarity: require
          value: .kb/proof/runs
---
Proves that proof runs shall be stored under .kb/proof/runs, against the code Kibi reads at ingest.
---
title: Kibi evidence levels shall be proved, tested, asserted and unverified, by an exhaustive proof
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
    - symbol_id: SYM-proof-evidence-level-vocabulary
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-evidence-levels
  proves:
    - CLAIM-ABCB82718BC90BF2
origin:
  kind: agent
  recorded_at: '2026-10-28T10:06:11.219Z'
id: TEST-proof-evidence-level-vocabulary
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-5f3ed66fff82912f59722a73
    test_id: TEST-proof-evidence-level-vocabulary
    scope: unit
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:24.345Z'
    finished_at: '2026-12-29T19:03:22.235Z'
    artifact_digest: fd79094cfb26ea3ec38ca232734a657e6fdb92993a566bf8c4db37ae0d09221e
    contract_hash: 55d9da62d52424f5e42b594d4fc7685b4e9dd490ee6399d179a9414a2f8434ae
    binding_hash: 8e5ec919ce29f12cdc328203a966455f4e9de879fa62c8b2902c4b65a3478c46
    fingerprint: eccd8d02aae10ccac140a0e5054823c4f34c1bc9534d86b07acc7f50c8b4695a
    fingerprint_components:
      contract: 55d9da62d52424f5e42b594d4fc7685b4e9dd490ee6399d179a9414a2f8434ae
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
      - symbol_id: SYM-proof-evidence-level-vocabulary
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
      test_id: TEST-proof-evidence-level-vocabulary
      domain:
        symbol_id: SYM-cli-evidence-levels
        members:
          - proved
          - tested
          - asserted
          - unverified
      results:
        - member: proved
          outcome: passed
        - member: tested
          outcome: passed
        - member: asserted
          outcome: passed
        - member: unverified
          outcome: passed
    certificate_digest: 106021b3e908d7c6aa3f69d5792aae6e4b4ddbf72661639e8e81586a0d4a5e8b
    claim_bindings:
      - claim_key: CLAIM-ABCB82718BC90BF2
        requirement_id: REQ-kibi-evidence-level-vocabulary
        fact_id: FACT-evidence-level-vocabulary
        binding: derived
        scope: code
        obligation:
          kind: set_equals
          members:
            - asserted
            - proved
            - tested
            - unverified
---
Proves that kibi evidence levels shall be proved, tested, asserted and unverified, against the code Kibi reads at ingest.
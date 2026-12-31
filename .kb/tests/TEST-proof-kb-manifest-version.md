---
title: The KB manifest version shall be 1, by an arithmetic proof
status: passing
tags:
  - proof
  - certificate
  - arithmetic
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-proof-kb-manifest-version
      target: default
  success_policy: all_required_first_attempt
  kind: arithmetic
  value_source:
    - symbol_id: SYM-canonical-KB_MANIFEST_VERSION
  proves:
    - CLAIM-BB1499C9D00BD828
origin:
  kind: agent
  recorded_at: '2026-10-28T19:01:43.659Z'
id: TEST-proof-kb-manifest-version
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-059636ce54efc14438f3d52a
    test_id: TEST-proof-kb-manifest-version
    scope: unit
    outcome: passed
    code_snapshot: 90d0f75a7caec1e3c8f881e9e18c3e6a64e23dabcf38d15a93e7b778c642a6f4
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T17:24:55.827Z'
    finished_at: '2026-12-31T18:05:12.580Z'
    artifact_digest: 692576f0666893020e56491a9b69099eec48c9e316650787954b31fba42814c6
    contract_hash: 966b1eb6994b508d9236e910d085a4ae204116072dc1a4a2b3df0ec4f2b2ab5b
    binding_hash: c80cd7eb5210f76943f3b2b0551eb65cd041282638c97f4cbf00642aa924ed53
    fingerprint: 7d536804aecddc25d73d567baa18a82afbb96406dd6faca8a459d76c07455600
    fingerprint_components:
      contract: 966b1eb6994b508d9236e910d085a4ae204116072dc1a4a2b3df0ec4f2b2ab5b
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
      - symbol_id: SYM-proof-kb-manifest-version
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: arithmetic
    evidence_level: proved
    certificate:
      version: kibi.code-certificate.v1
      kind: arithmetic
      test_id: TEST-proof-kb-manifest-version
      variable: manifest_version
      value_type: int
      assumptions:
        - operator: eq
          value: 1
      claim:
        operator: eq
        value: 1
    certificate_digest: 2e860a9e305906a6a422b1786e53af7e639e2d7b865999f00211e9db79cc3b99
    claim_bindings:
      - claim_key: CLAIM-BB1499C9D00BD828
        requirement_id: REQ-cli-kb-layout-paths
        fact_id: FACT-kb-manifest-version
        binding: derived
        scope: code
        obligation:
          kind: numeric_constraint
          operator: eq
          value: 1
          value_type: int
          variable: manifest_version
---
Proves that the KB manifest version shall be 1, against the code Kibi reads at ingest.
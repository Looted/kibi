---
title: The schema 22 upgrade rewrites nothing and warns that older releases quarantine a test with case_witnesses
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - migration
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-schema-22-case-witnesses
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-17T18:38:02.758Z'
id: TEST-kibi-schema-22-case-witnesses
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-1331672ef8044ed3e01415f0
    test_id: TEST-kibi-schema-22-case-witnesses
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:46.922Z'
    finished_at: '2026-12-31T11:00:07.640Z'
    artifact_digest: 89e2ca2d571cb924f37895a9664da3ad4166c63af7609faa3f0e028b206215b8
    contract_hash: e2f83aa1b73e7dea482a4eb6416c284f905e93a9c76949e5881ffd50172fa2da
    binding_hash: bbd3dbfd9b21eba2885f4cb6583594824413cc2c35b9a3f1e9e2de0802fe7007
    fingerprint: 5e4ff307f28e4190f36f0082e0f5cd65864102059f7bb96554322294aa32b026
    fingerprint_components:
      contract: e2f83aa1b73e7dea482a4eb6416c284f905e93a9c76949e5881ffd50172fa2da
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
      - symbol_id: SYM-test-kibi-schema-22-case-witnesses
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-kibi-schema-22-case-witnesses: the schema 22 note says what case_witnesses is for and ends with Nothing is written, a schema 21 knowledge base runs only that step and prints only that note in both the dry run and the apply, and the step list ends with case-witnesses-v22.
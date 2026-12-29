---
title: kb_upsert derives and replaces fact claim_key and predicate canonical_key
status: passing
verification_scope: end_to_end
origin:
  kind: agent
  recorded_at: '2026-12-29T09:35:40.846Z'
id: TEST-upsert-derives-fact-keys
type: test
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-write-ergonomics-pr1
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b317af369d4c11f9fe960ea2
    test_id: TEST-upsert-derives-fact-keys
    scope: end_to_end
    outcome: passed
    code_snapshot: 13c8d688dcbebc2417d401b9e47d24801316cb8655c1a967f63f695a21221495
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-29T10:06:37.589Z'
    finished_at: '2026-12-29T10:06:38.281Z'
    artifact_digest: e7636aed28a4fafc9e7460838b3e3b10fb4f4a73a48f9a45970155640dc596e5
    contract_hash: 6ffe9cd235276fe91473c518dffa647edfe1ab9e60d82ab70f3c859ea0e56171
    binding_hash: 42b0d20cd973fa57750481ae1cf53e57f2f31319636bc09f9888717d123726c6
    fingerprint: d4f7609ab00d8fad21918951201430955fbf3b0c49815d9d8e25f97623557fde
    fingerprint_components:
      contract: 6ffe9cd235276fe91473c518dffa647edfe1ab9e60d82ab70f3c859ea0e56171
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
      - symbol_id: SYM-test-write-ergonomics-pr1
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Exercises withDerivedFactFields and canonicalPredicateKey in packages/cli/tests/operations/write-ergonomics-pr1.test.ts and packages/cli/tests/consumer/upsert-review-lanes.test.ts, verifying omitted and mismatched claim_key and canonical_key are derived or replaced and reported in derivedFields while observation and meta facts stay keyless.
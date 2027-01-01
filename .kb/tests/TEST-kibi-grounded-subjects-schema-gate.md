---
title: The grounded-subject rule is judged from schema 24
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-grounded-subjects
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-26T09:06:52.460Z'
id: TEST-kibi-grounded-subjects-schema-gate
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-47b914d28927f9438ac7f597
    test_id: TEST-kibi-grounded-subjects-schema-gate
    scope: end_to_end
    outcome: passed
    code_snapshot: d1a85542a5c624c2671bd7fe16ba5902a7d57c93b29381ca5441e8a1610ac97b
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2027-01-01T04:46:58.363Z'
    finished_at: '2027-01-01T06:04:39.235Z'
    artifact_digest: c4a0157b7510c743422cad870417f6acdc632b0ac29e41122d8ae37c18f0cce8
    contract_hash: ff381d1b997f09f0b84401b5c1ff02deb4d82f2ec8959c0e80cee26a3b731f5f
    binding_hash: 20a37aedc334ef0f52f7756b237be1aa5b13c49e22d758e3d55237acf9b8f8c5
    fingerprint: 0e2611ca45ec48109f97450eb5393c76c3d5f37938aa7b0e1dc80845494a749d
    fingerprint_components:
      contract: ff381d1b997f09f0b84401b5c1ff02deb4d82f2ec8959c0e80cee26a3b731f5f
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
      - symbol_id: SYM-test-kibi-grounded-subjects
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs kibi check through the built CLI on a knowledge base with a claim grounded on an archived subject, once on schema 24 and once older, so upgrading Kibi alone cannot turn an older knowledge base red.
---
title: Numbers and bracketed text written through the CLI read back as written
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-cli-typed-values-read-back
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T01:36:59.806Z'
id: TEST-cli-typed-values-read-back
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2ba14ba32ff0e19acfaa34e5
    test_id: TEST-cli-typed-values-read-back
    scope: end_to_end
    outcome: passed
    code_snapshot: 05d6c1cbcc02d11394ab7c0f8719ed685838c40126f999e027f03bf67976297e
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T10:35:12.174Z'
    finished_at: '2026-12-31T11:05:43.580Z'
    artifact_digest: 89eaeda49b63b1a078f8d445453aa3ed0b220615d0aa95056448eeacfd58bc67
    contract_hash: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
    binding_hash: 6149b5e4d42baf3f7a42415a63b6b6e8098d2e01518c5d1ce3dd662ed2525a0f
    fingerprint: dabe867ed4ddcab767ab5c3f976f21760b5858f8fd1ce8dff28808f5292bc782
    fingerprint_components:
      contract: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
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
      - symbol_id: SYM-test-cli-typed-values-read-back
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Writes negative numbers and bracketed text with kb_upsert and reads them back with kb_query, then adds sources holding NaN and an infinity and checks that sync quarantines only those.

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
    receipt_id: PR-82e7a8c60a0d4524f8457bd4
    test_id: TEST-cli-typed-values-read-back
    scope: end_to_end
    outcome: passed
    code_snapshot: 4d3f45712fb2bcd289bef3ac1d6292c76c74d3373bbd7ce4fac4876c92de5221
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-23T07:50:45.932Z'
    finished_at: '2026-12-23T07:50:55.023Z'
    artifact_digest: 58129b5800b29872543133c6380b8187bb2fb4f449c6108aa343f6e119f8f5ef
    contract_hash: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
    binding_hash: 6e6f2ed97673ff75e7ab40d7f52f3e92214a43774b47741a7fba2d54244ab4ce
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

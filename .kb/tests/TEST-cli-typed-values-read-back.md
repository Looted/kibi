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
    receipt_id: PR-20a9b62ade00bb64600887f5
    test_id: TEST-cli-typed-values-read-back
    scope: end_to_end
    outcome: passed
    code_snapshot: ea2143a1bcad4b7decc89813db7d692a97c847f4fc6466c0518dd1451c9de220
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-30T19:46:37.677Z'
    finished_at: '2026-12-30T19:46:47.129Z'
    artifact_digest: fbe68eae30399d4538460314555550e51c758c3d19a3ed2d6f4c2fe217a043af
    contract_hash: 2ae2e4b06042540db875cc57e67503d8b387f2738c5c5ed3f778df4c36b5192c
    binding_hash: 0409b42ef387534bfd6d3cc9054a7ee4b1b4531d93b8c6e6332ddb6d105e38b5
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

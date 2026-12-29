---
title: The staged check names a class with an annotation macro by its own name, also when declared forward, and refuses a file that cannot be read past such macros
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: packages/cli/tests/commands/check-staged-cfamily-class-heads.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-staged-class-heads-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-27T19:16:11.013Z'
id: TEST-cfamily-staged-class-heads
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2fe9d75ae8f1f395ddafbd84
    test_id: TEST-cfamily-staged-class-heads
    scope: end_to_end
    outcome: passed
    code_snapshot: b69158ad80726a21b01e49966d113f9c89e39fc2ab5f40a4ec3959e40fd4600e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-27T22:14:56.491Z'
    finished_at: '2026-12-27T22:15:14.739Z'
    artifact_digest: dc420f27cd382b70388aedac6faee9053d4dbfe0926a6f1431c97a75f940d68a
    contract_hash: acc565686dc93b686ec464be7bc5ce6eb69d395408cfc5c3fb39edca1aa63ee9
    binding_hash: 5bec96c4f14e278a7bb72c70a6afa9625fa930ccd0b671b964c8721a1780cf4f
    fingerprint: acb6c1bd21d9c192beaf2b45e1dd7cb9a89829e310715a8271c0735f1134bb44
    fingerprint_components:
      contract: acc565686dc93b686ec464be7bc5ce6eb69d395408cfc5c3fb39edca1aa63ee9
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
      - symbol_id: SYM-cfamily-staged-class-heads-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Runs `kibi check --staged` in a repository that selects the tree-sitter plugin, on a C++ class with an export macro before its name, with and without a forward declaration of it, and on a file that cannot be read past such macros.
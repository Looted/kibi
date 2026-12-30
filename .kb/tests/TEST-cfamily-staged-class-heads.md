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
    receipt_id: PR-3501dbe94acaa98c95551dbb
    test_id: TEST-cfamily-staged-class-heads
    scope: end_to_end
    outcome: passed
    code_snapshot: 86a6d62a6940f903f08cf3ceaf17eb7b4c7f1f2584a599eaeb19ea977e408655
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T04:28:41.507Z'
    finished_at: '2026-12-30T04:52:53.313Z'
    artifact_digest: 35520612d183de039599a945b0be7cc2354ebd47d2ce595c47edadc0d6c53d7d
    contract_hash: acc565686dc93b686ec464be7bc5ce6eb69d395408cfc5c3fb39edca1aa63ee9
    binding_hash: bcae497cbcab0b5df0d4fd840d1be6014247a5693f565d094d46273b40966f00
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
---
title: The installed engine reports an obligation covered only by a scenario that states its values
status: passing
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/derived-test-obligations.test.ts
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-kibi-test-obligation-coverage
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-23T09:23:23.376Z'
id: TEST-e2e-kibi-test-obligation-coverage
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b5179900aea0cc26a3def347
    test_id: TEST-e2e-kibi-test-obligation-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 1c86a225580fbfc2ea9978a015605b02d3e590bfecf402b0e22403f6f5257c4e
    binding_hash: f989519e75d2c634255f9e26d779ea916540c5d34f054366a89af9e9e63748ef
    fingerprint: da73341afb9b44749726e10e51eb7afc0dda45c4e19aa46ba2870cf6fb49ce10
    fingerprint_components:
      contract: 1c86a225580fbfc2ea9978a015605b02d3e590bfecf402b0e22403f6f5257c4e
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
      - symbol_id: SYM-e2e-test-kibi-test-obligation-coverage
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The derived obligations are reached through the typed engine interface the packages publish, so the rule is exercised with packed installs: the CLI writes the requirement, facts and scenarios, and the installed engine derives the obligations.
---
title: The installed engine reports an obligation covered only by a scenario that states its values
status: pending
verification_scope: end_to_end
verification_perspective: consumer
text_ref: documentation/tests/e2e/packed/test-obligation-coverage.test.ts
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
    receipt_id: PR-29a88972c68848c27680fa74
    test_id: TEST-e2e-kibi-test-obligation-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: 3cd8d68672c7e1f3d206df71b5d46fd5db36cced99ba5cdd3adc4d74115a7059
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-23T09:30:38.877Z'
    finished_at: '2026-12-23T09:32:55.787Z'
    artifact_digest: 1426debd6e4a41c56b558b53dcda06f4acf2c112af9347814a898c6a7bb163b7
    contract_hash: 1c86a225580fbfc2ea9978a015605b02d3e590bfecf402b0e22403f6f5257c4e
    binding_hash: ac15df8728edef4f76b7cd19e2113d0b2549ff341cc5b5ff3a4d6add00a2b761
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
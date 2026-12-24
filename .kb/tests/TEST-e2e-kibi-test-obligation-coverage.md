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
    receipt_id: PR-162af6034a18de9db52bc11a
    test_id: TEST-e2e-kibi-test-obligation-coverage
    scope: end_to_end
    outcome: passed
    code_snapshot: d3b4e305275fefa594724d7efe869bd431aad24159b243b3608308760a99e05f
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T02:19:12.926Z'
    finished_at: '2026-12-24T02:21:04.081Z'
    artifact_digest: 0dac7d8ee52ad7b2b49add51fc5d6a83a804404f7379e643148c8b86aacf3e63
    contract_hash: 1c86a225580fbfc2ea9978a015605b02d3e590bfecf402b0e22403f6f5257c4e
    binding_hash: 4888c80297feb65879584fbf9ac2a65de357fdd39ce103931fb11561db87f52e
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
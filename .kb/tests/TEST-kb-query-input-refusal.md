---
title: kb_query input refusal tests
status: passing
priority: must
verification_scope: end_to_end
verification_perspective: internal
tags:
  - mcp
  - query
origin:
  kind: agent
  recorded_at: '2026-12-18T14:01:09.991Z'
id: TEST-kb-query-input-refusal
type: test
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-query-input-refusal
      target: default
  success_policy: all_required_first_attempt
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f0d77a21359fa7b9589adfef
    test_id: TEST-kb-query-input-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: e47dcff6a6e414276fd140fe5f62b1498ad9199126e6de40930dd1649c06f15a
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2027-01-01T16:04:06.035Z'
    finished_at: '2027-01-01T16:16:09.538Z'
    artifact_digest: 3ffa2f45bdde0a38dafa4afbd8f75a6e0299873c56690ae42932c4f77ef15b02
    contract_hash: cde7e642c039719f15e4b1234003fc07fcb420cb6377249eff640b9ac7904296
    binding_hash: cc545273b5bf2d300abcd4b634271eae13ba29fbc42ca817345a614ee5a5cc5c
    fingerprint: 6c20e0b66919fbe49cc378190ee0997a43fb226721e46df7b8ca6d3c8d7304cc
    fingerprint_components:
      contract: cde7e642c039719f15e4b1234003fc07fcb420cb6377249eff640b9ac7904296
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
      - symbol_id: SYM-test-kb-query-input-refusal
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Checks that every kb_query input mistake (unknown type, includeBody without id, typed fact filters that do not apply or are empty, limit or offset that is not a non-negative number) throws a VALIDATION_FAILED refusal (packages/cli/tests/public-coverage/operations/discovery-executors.coverage.test.ts, packages/cli/tests/public-mutation/operations/discovery-query.mutation.test.ts), that a failure inside the query keeps its cause and a coded error passes through unwrapped (the same coverage test), and that telemetry counts the refusal as rejected and names a crash by its cause (packages/mcp/tests/usage-telemetry.test.ts).

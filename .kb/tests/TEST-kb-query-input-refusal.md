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
    receipt_id: PR-9b51765ac9465aa7c84b2213
    test_id: TEST-kb-query-input-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: cde7e642c039719f15e4b1234003fc07fcb420cb6377249eff640b9ac7904296
    binding_hash: 69820aea70507a41fbfb0e29797b63d7c9b6fe781a7ddd4484f074b08337da3d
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

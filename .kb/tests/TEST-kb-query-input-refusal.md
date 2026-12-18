---
title: kb_query input refusal tests
status: pending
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
    receipt_id: PR-447baad6966d14b69ae366cc
    test_id: TEST-kb-query-input-refusal
    scope: end_to_end
    outcome: passed
    code_snapshot: 8a3ca26187f5c48e707c6884fb7e0443000a970c13336e4edd5a820e9170f315
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-18T22:07:52.689Z'
    finished_at: '2026-12-18T22:07:53.505Z'
    artifact_digest: a301c0aabfbbc3a4b82afb40129aafe855a945e90f7305726fb18b9c788fe2a7
    contract_hash: cde7e642c039719f15e4b1234003fc07fcb420cb6377249eff640b9ac7904296
    binding_hash: ea220ef5134ab42833b1b8cd7487f567d06f9c8b790505fc106602aab1a63145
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

---
title: Positive scenario rule and schema 17 acknowledgement tests
status: passing
priority: must
tags:
  - kb
  - domain-subjects
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-must-positive-scenario
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-13T04:00:00.000Z'
id: TEST-kb-must-positive-scenario
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-3cf0118c4cba88937141db66
    test_id: TEST-kb-must-positive-scenario
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b48ec20b546353a08268ef73d8f23655891bb0daeb5d73ea01858404caaca01
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-16T04:46:35.329Z'
    finished_at: '2026-12-16T05:04:32.961Z'
    artifact_digest: e923f3ca80424ee20f79674b243b77f2d7f1a91f534220a26934ff2fded6becd
    contract_hash: 1b9b8443c06a2c64f78b561d15ce91d66ebed32b4cbf328cf4dc54a2340efc7e
    binding_hash: cbdabc3b0dbe381bb427f2588f196f4b4d3c1ddf1d243da0e6bc7e5891505b8e
    fingerprint: b172c6a02e6d37a59fd9c5249b6efc706dbca717a25cbc0aeb2a84d56edb3a02
    fingerprint_components:
      contract: 1b9b8443c06a2c64f78b561d15ce91d66ebed32b4cbf328cf4dc54a2340efc7e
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
      - symbol_id: SYM-test-kb-must-positive-scenario
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Runs the real `kibi` CLI on a temporary Git workspace (packages/cli/tests/consumer/positive-scenarios.test.ts): a must requirement on the call quota written before a `kibi migrate --yes` from schema 16, which the manifest then records; a new unmodeled must requirement on the same subject, checked with `kibi check --rules must-positive-scenario` before it has a scenario, with a success scenario that assumes nothing, and with one that assumes the quota is used up; and `kibi check --rules scenario-feasibility`, which then refuses that scenario and names the quota requirement. Unit suites cover each finding, the schema and rule gates, the acknowledgement and the Prolog gap predicate.

A false pass would be a check that reports nothing because the rule never ran; the test therefore also expects the findings it should get (the new requirement without a scenario, then without an assumption on its subject) and the feasibility refusal.

---
title: A real SkillOpt cell runs on the Claude Code host through the CLIs with a stub model
status: passing
priority: should
tags:
  - skillopt
  - claude-code
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-skillopt-claude-code-host
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-e2e-skillopt-claude-code-host
    target: default
    native_id: documentation/tests/e2e/skillopt-claude-code-host.e2e.ts::skillopt Claude Code host e2e
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-05: continue PR 331 on another agent host Maintainer decision, 2026-11-11, approving the entity context recovered from history in the KB gold-standard review (context batch 6): "Ok"'
  recorded_at: '2026-10-05T22:05:47.109Z'
id: TEST-e2e-skillopt-claude-code-host
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-d5a1918703d50a4d2f6bd0c8
    test_id: TEST-e2e-skillopt-claude-code-host
    scope: end_to_end
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: 02cdbc61eab27f0b1203de8a66cbc91c48c20ebdba40e826e70b19d8fb2e5133
    binding_hash: bdbfed40fadf96bbb42c9e969787c4b3d0fd5414632b80bc3a86db3bf168a68c
    fingerprint: edc50f34845b35fae0302426ae504ffff6e362237aabdce36718803cd4b1017d
    fingerprint_components:
      contract: 02cdbc61eab27f0b1203de8a66cbc91c48c20ebdba40e826e70b19d8fb2e5133
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 026e6d9cbb631b49256a4174b1cd66b151d0ba30dcd63719b5792e5a33baaa2f
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-e2e-skillopt-claude-code-host
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---

## Context
This runs one real cell through the CLIs with a stub model, so no paid launch is needed. It checks the pinned model, the strict MCP config, file rules, denied private roots and the filtered environment.

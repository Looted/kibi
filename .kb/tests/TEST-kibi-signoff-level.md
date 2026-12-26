---
title: 'Signoff and the Kibi level: the level is shown, and a level change and each lowered floor are decisions'
status: passing
verification_scope: end_to_end
verification_perspective: internal
tags:
  - levels
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kibi-signoff-level
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-25T13:40:41.657Z'
id: TEST-kibi-signoff-level
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-6794575b072b5c36dab8f44a
    test_id: TEST-kibi-signoff-level
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: f9d4a0f9e236e2b36acdf8799e46d4a5bfb327049c2117517a4ad143522b4a8d
    binding_hash: 95109d225275c313fd03199e9bc44736c28be660bfc57816ddf17da6ef6cba5c
    fingerprint: 16cbd5a83dacdbc5608e82dbf4945d24d551cff6b5085a81dd8d1741856afe9d
    fingerprint_components:
      contract: f9d4a0f9e236e2b36acdf8799e46d4a5bfb327049c2117517a4ad143522b4a8d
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
      - symbol_id: SYM-test-kibi-signoff-level
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Automated verification lives in `packages/cli/tests/signoff/collect-mutation.test.ts`, `markdown-render.test.ts` and `html-render.test.ts`. They check that the summary and questions views carry the level and where it is set, that a level change against the base commit and each changed requirement whose floor is lower are listed as decisions while a raise, a retired requirement and an unchanged level are not, that the staged view reads the index and .kb/setup.json without a root package.json, and that the Markdown and HTML views show the level line and a Decisions only you make section.

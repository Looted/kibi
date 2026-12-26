---
title: Verifies test ownership by pull-request CI, recursive Prolog coverage, the Node matrix declaration and the packed Node.js smoke
status: passing
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-no-orphan-tests
      target: default
    - symbol_id: SYM-test-node-runtime-contract-smoke
      target: default
    - symbol_id: SYM-e2e-node-runtime-contract
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-21: wire all Prolog .plt suites without retries, add a zero-orphan-test CI check, and add Node 22/24 and Windows CI matrix legs.'
  recorded_at: '2026-12-22T20:19:05.406Z'
id: TEST-ci-zero-orphan-and-node-matrix
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-2c12a62c3bdf1249b74ce98f
    test_id: TEST-ci-zero-orphan-and-node-matrix
    scope: end_to_end
    outcome: passed
    code_snapshot: a8535f03b054cde9bc9a0ba438b0ee1375639d2725d8f0e7b7e4e5842795367d
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-26T00:40:31.815Z'
    finished_at: '2026-12-26T01:09:00.383Z'
    artifact_digest: 09cf4c46a4560bb2c8a2705e5b6447f66e0e76092025689115fff7c0f4434dfc
    contract_hash: eddf934e89f4dc46eaad234811d38ae995afd5155b180128ba69d690575f2d84
    binding_hash: 2dcf195afd05bd6d1489da61259e9c36b043c3d9201a55e9ad2a066ab70925ec
    fingerprint: 4563102247474f82de3a174b6f986b3cbed2ff66fb94b0601be2387c38d41e22
    fingerprint_components:
      contract: eddf934e89f4dc46eaad234811d38ae995afd5155b180128ba69d690575f2d84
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
      - symbol_id: SYM-test-no-orphan-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-node-runtime-contract-smoke
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-e2e-node-runtime-contract
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

The proof step runs the zero-orphan audit and its fixture-tree detector tests, the CI workflow contract checks (no Prolog retry loop, a Node 22/24 matrix on Linux and Windows), the recursive Prolog --test-dir runner suite, and the packed runtime smoke: freshly packed tarballs are installed and the CLI, kibi-engine daemon, kibi-mcp server, ESM entrypoints and host hook runners are exercised under the Node.js of the proof runner, on its operating system.

The proof does not run Node.js 22, Node.js 24 or Windows. Those runs happen only in the ci-node-runtime-matrix job; the proof shows that the job is declared and that the script it runs passes.
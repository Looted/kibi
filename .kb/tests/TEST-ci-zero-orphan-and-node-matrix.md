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
    receipt_id: PR-07bac97cbe4dc9e6334682f5
    test_id: TEST-ci-zero-orphan-and-node-matrix
    scope: end_to_end
    outcome: passed
    code_snapshot: 6eab86fcd24320ce7de4d7a6584dab996ebaa66f30fe1a195f305d53faeff37e
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-26T02:26:30.728Z'
    finished_at: '2026-12-26T02:27:01.356Z'
    artifact_digest: 468d42956dcd8cefefb79b6492b2a777e9fd42a9ad910bf156123e9e0ea7e802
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
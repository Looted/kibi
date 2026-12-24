---
title: Built CLI rejects outside-workspace symbol sourceFile paths
status: passing
tags:
  - security
  - symbols
  - coordinates
  - e2e
verification_scope: end_to_end
id: TEST-symbol-sourcefile-workspace-confinement
type: test
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-symbol-sourcefile-workspace-confinement
      target: default
  success_policy: all_required_first_attempt
proof_bindings:
  - symbol_id: SYM-test-symbol-sourcefile-workspace-confinement
    target: default
    native_id: packages/cli/tests/consumer/symbol-sourcefile-workspace-confinement.test.ts::built CLI rejects outside-workspace symbol sourceFile::preview write refuses absolute and ..-escaping sourceFile paths
    source_file: packages/cli/tests/consumer/symbol-sourcefile-workspace-confinement.test.ts
    line: 36
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-a8fa6f96ee1bbc47a556e90c
    test_id: TEST-symbol-sourcefile-workspace-confinement
    scope: end_to_end
    outcome: passed
    code_snapshot: 3b0bf816fcc0b6f93d2966bbe13d278f67947fb995dfe03e2a730649d4860958
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-24T19:27:29.679Z'
    finished_at: '2026-12-24T20:21:55.620Z'
    artifact_digest: 919c6d2c23cd39051bc05c68c6b88d68a820eaa5a04a94bc64291e1e5b4b2ecf
    contract_hash: db6265a911023e2c15768e94e70c6c32c77d57eca5a1d4bf460e871b74519554
    binding_hash: 6857459b2c1467fb5f7a3fc8662bde3019866de73373360135f410a89a974f6a
    fingerprint: bae6ee86c5d8b755bfdb177c22dcf936be4f0b1e88f266d4a412ab26e44f7faf
    fingerprint_components:
      contract: db6265a911023e2c15768e94e70c6c32c77d57eca5a1d4bf460e871b74519554
      integration: 41d3ed0ab7afab1838edccfd3c24450bd77214cd1a41cdc82378e69a99b2e84f
      command: 7c365191a875641a88c83d96feedbb95a8c54007a2602b1eaa2e7742d2ae0e24
      bindings: 0828cfa60f05499124f23f9e495dc6190911688949f53624495ca8918d059e33
      producer: 3f1ef45ea6f7a150dff44ba43ea098e729d8dcd4e35f67bb455191a7f38609be
    integration_id: self-proof
    producer:
      name: kibi-command-producer
    command_argv:
      - node
      - scripts/run-proof-producer.mjs
    run_outcome: passed
    proof_results:
      - symbol_id: SYM-test-symbol-sourcefile-workspace-confinement
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Drives a fresh workspace through the built `kibi` binary (`packages/cli/tests/consumer/symbol-sourcefile-workspace-confinement.test.ts`). It asks the public write surface to accept a symbol whose `sourceFile` is absolute or uses a `..` escape, and asserts the payload is refused with a workspace-relative path error so coordinate refresh cannot probe outside the repository.

Unit regressions remain in `packages/cli/tests/utils/repo-relative-path.test.ts`, `packages/cli/tests/operations/mutation-validation.test.ts`, and `packages/cli/tests/operations/symbol-refresh.test.ts`.

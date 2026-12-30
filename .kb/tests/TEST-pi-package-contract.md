---
title: Verify the @getkibi/pi package contract
status: passing
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  ref: Maintainer decision on 2026-12-25, choosing "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?".
  recorded_at: '2026-12-25T02:33:06.623Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-pi-package-contract-test-suite
      target: default
  success_policy: all_required_first_attempt
id: TEST-pi-package-contract
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-4c229a18e3f3e29681f1e51c
    test_id: TEST-pi-package-contract
    scope: end_to_end
    outcome: passed
    code_snapshot: 57e27edd64edd18c9c5379e4567c51e3f12fe98b74ba2922578e7909ade4b69c
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T07:34:05.034Z'
    finished_at: '2026-12-30T07:59:34.327Z'
    artifact_digest: 0f047cd48409cbe85a88a6baa474b860b04678f546a83c2e5c1e94fcb809492f
    contract_hash: d102fe6c2142efee3ab7a9de70da71be9c3867a1d29a0cad71aa08c4d842d68b
    binding_hash: fdbac641c0c1965a24a94be6bb64d3680ccaa8a5cfae364066b0f33870ab0451
    fingerprint: 54233220c89bff168da7ac42681968da7111adb4badf356be0c07e680e786adb
    fingerprint_components:
      contract: d102fe6c2142efee3ab7a9de70da71be9c3867a1d29a0cad71aa08c4d842d68b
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
      - symbol_id: SYM-pi-package-contract-test-suite
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
`bun test ./packages/pi/tests/package-contract.test.ts` reads the package manifest and compares the bundled skills with the canonical skills.
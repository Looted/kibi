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
    receipt_id: PR-e331a79891bae48b82bc8b47
    test_id: TEST-pi-package-contract
    scope: end_to_end
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:50.490Z'
    finished_at: '2026-12-30T03:04:44.379Z'
    artifact_digest: cd74d225c0654d16e67b51e4739c2f141d56324c806c6c00ae4f4e8f49741a21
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
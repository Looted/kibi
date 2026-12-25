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
    receipt_id: PR-1223cd1e50faefa81b0b9248
    test_id: TEST-pi-package-contract
    scope: end_to_end
    outcome: passed
    code_snapshot: 4f9f25240a8b5158f124d60b4fb3571db39f21c5e02712a9891ce8c11b89fb13
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-25T02:50:34.731Z'
    finished_at: '2026-12-25T02:50:34.819Z'
    artifact_digest: 083103e3192004aed5ad8c54b18a97e418ded767b9753aef2c6f504f231d98d6
    contract_hash: d102fe6c2142efee3ab7a9de70da71be9c3867a1d29a0cad71aa08c4d842d68b
    binding_hash: 9b37433dd0853ce84d2d072ad83c9c6c1b46cd069b75f07e2e43368fcb6fadd8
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
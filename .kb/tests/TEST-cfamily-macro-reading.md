---
title: A part of a C or C++ file that only its macros keep from parsing is left out and reported at its place, and the rest of the file is read
status: passing
verification_scope: unit
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-cfamily-macro-reading-tests
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-27T12:23:15.898Z'
id: TEST-cfamily-macro-reading
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-e36797ba39d6f91d31016fba
    test_id: TEST-cfamily-macro-reading
    scope: unit
    outcome: passed
    code_snapshot: 49c411dbef97c28b84ae9cf5642bf39bae6bbc6ea65596a5adbc89f15907874f
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T02:37:50.490Z'
    finished_at: '2026-12-30T03:04:44.379Z'
    artifact_digest: cd74d225c0654d16e67b51e4739c2f141d56324c806c6c00ae4f4e8f49741a21
    contract_hash: 8d619ca457e147c8c36149ebd19e7df83932d096640f3c6c42b80c2718b763c9
    binding_hash: a14b268c47caf3f7bf2cb8a4f55a068ee9fb39b52bf7dca1f3f3680006844cf8
    fingerprint: c07cc4a078113ba3312d8a529df65ff3d1131940c05eb7e735283e2ba7d1234f
    fingerprint_components:
      contract: 8d619ca457e147c8c36149ebd19e7df83932d096640f3c6c42b80c2718b763c9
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
      - symbol_id: SYM-cfamily-macro-reading-tests
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
## Context

Reads annotation macros before class names, macro calls where names stand and parts that do not parse, and checks the names and the places reported, and that a file stays refused where no macro explains a part or a macro could reach past it.
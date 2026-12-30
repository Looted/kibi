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
    receipt_id: PR-f8e78b0843a7036e8eb6bf98
    test_id: TEST-cfamily-macro-reading
    scope: unit
    outcome: passed
    code_snapshot: dc2661619af11fa3347d5d1b3052faf13cb881eda0622e5e7fceb866c450ce9b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T15:38:25.697Z'
    finished_at: '2026-12-30T16:21:47.490Z'
    artifact_digest: 8e6542cdc92dc19321a47b827a444402d703a9e6e20d8925d064eb4839a46cd1
    contract_hash: 8d619ca457e147c8c36149ebd19e7df83932d096640f3c6c42b80c2718b763c9
    binding_hash: 6621fa3568eeafe899eac2b54474fa0e634468c99069b8646646cdb0bd3b3bc4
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
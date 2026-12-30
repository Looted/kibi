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
    receipt_id: PR-c9fda6475359a3cac7296996
    test_id: TEST-cfamily-macro-reading
    scope: unit
    outcome: passed
    code_snapshot: 25cfb7aa28100bdcb05bfad58cec9d8a120dfa710b7bf950cd632a8a7eb02c28
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-30T10:51:29.523Z'
    finished_at: '2026-12-30T11:33:27.949Z'
    artifact_digest: 249ad9572cce13b736ac2254a29a019170a02ab0a4e2f29e92005e17d6477588
    contract_hash: 8d619ca457e147c8c36149ebd19e7df83932d096640f3c6c42b80c2718b763c9
    binding_hash: 563f5221159f5e6ed5c622078bb76a271deb1d6cb7a98a405cea0bd60810e0c6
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
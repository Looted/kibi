---
title: Operational artifacts and receipt-only edits keep the verification snapshot clean
status: passing
verification_scope: end_to_end
verification_perspective: consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-test-snapshot-relevance
      target: default
  success_policy: all_required_first_attempt
id: TEST-e2e-snapshot-relevance
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-f68ec4538aa97d1add88ad49
    test_id: TEST-e2e-snapshot-relevance
    scope: end_to_end
    outcome: passed
    code_snapshot: e5ac908dd572427141d932aba8ecc96f01ed5ca5863978db35e2b47e32f356d0
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-29T18:41:50.092Z'
    finished_at: '2026-12-29T19:15:46.741Z'
    artifact_digest: 085fc58c180a23b21d83e7fd4c9fdcca5594041cc3478e176901286107ce7535
    contract_hash: 22bcb0de945e3c3c136d816dcbdb4efa9c544318af340adb7fadfa6c8af8ea5c
    binding_hash: 427b27d285a865bb331dd94338fa4f1aace28d1e4617ac4879e077b40c814a51
    fingerprint: 94ebe6fbfcb49295503cceff9ce8cb0294af4b86ad6bab9cd430062f96581012
    fingerprint_components:
      contract: 22bcb0de945e3c3c136d816dcbdb4efa9c544318af340adb7fadfa6c8af8ea5c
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
      - symbol_id: SYM-e2e-test-snapshot-relevance
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: kibi migrate v5->v6
  recorded_at: '2026-10-04T01:17:15.284Z'
---

Packed end-to-end regression for operational artifacts and receipt-only edits keep the verification snapshot clean.

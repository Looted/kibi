---
title: Read hook rows name the requirements of symbols the code in view calls
status: pending
priority: should
verification_scope: end_to_end
verification_perspective: internal
tags:
  - hooks
  - read-rows
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-hook-read-called-symbol-rows
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-09T22:35:18.509Z'
id: TEST-hook-read-called-symbol-rows
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-b3c53e163e95520c79f529b6
    test_id: TEST-hook-read-called-symbol-rows
    scope: end_to_end
    outcome: passed
    code_snapshot: 387817a0625fecdd3d848c660650559edbdc809f9268a33ecd3c82237229d540
    environment_hash: 8c28bfe97999f50f6b499d06d26c16ce63bd84a450e406e91985a733468b47c7
    started_at: '2026-12-10T00:29:02.590Z'
    finished_at: '2026-12-10T00:29:02.757Z'
    artifact_digest: 06e2489429df85f8b0105586445d1457d2b2a25a427a57aaf4cdd7456c502d80
    contract_hash: 3ff1331739a3af0a26c54a168fc1ed2a317fe86c40af62262800823eb682e860
    binding_hash: 817622676fb8557ed39f13e16d52c8747e4a41b2e115a911e648a7a26ca50ee2
    fingerprint: 7f909b4fbce72a7d2d30b70c610d66b139c5c102927fb40b98839fabb6056159
    fingerprint_components:
      contract: 3ff1331739a3af0a26c54a168fc1ed2a317fe86c40af62262800823eb682e860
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
      - symbol_id: SYM-test-hook-read-called-symbol-rows
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Proves REQ-hook-read-called-symbol-rows: a whole read, a ranged read and a search of a handler show the row with its via symbol and file and the first sentence of its reason, rows of code defined in view come first, and the once-per-session, per-event, session row and session character limits drop what does not fit. A false pass would be a called row shown ahead of an in-view row. Keys of configuration symbols are read as references to the symbol, including through property chains in nested paths, and a key two configuration symbols define names nothing.

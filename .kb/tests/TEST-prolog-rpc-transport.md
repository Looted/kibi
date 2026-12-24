---
title: J-frame RPC transport tests
status: active
priority: should
origin:
  kind: agent
  recorded_at: '2026-12-22T22:57:17.167Z'
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-prolog-rpc-transport
      target: default
    - symbol_id: SYM-test-prolog-rpc-process
      target: default
  success_policy: all_required_first_attempt
id: TEST-prolog-rpc-transport
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-66d68f95a951876d62b9e5cc
    test_id: TEST-prolog-rpc-transport
    scope: end_to_end
    outcome: passed
    code_snapshot: 1e4dc0009ced5c2a09f232ee4ce20db6992a8affc467cfebbbee4afb7db9f263
    environment_hash: 0cc9b1056827c082ba7fde13e12a6fc34fc4f1aaab90a190610d3107646ae956
    started_at: '2026-12-24T00:42:55.440Z'
    finished_at: '2026-12-24T00:42:55.796Z'
    artifact_digest: b372fd1358274e2542f97776b2c82d2b9aa5e54931a3152ec57180f74ace6805
    contract_hash: 97e5fcb6313f852584f2f042128ac1c9d294c22f93dcb4494c1dad0bf6048614
    binding_hash: 2b5941a8be9a949708293932e80397112812196360dc4bcec33c9f57a60a261f
    fingerprint: 74cd1834e3bff17f7b6e38b847051ab66eae3373961950227250c0d59a5b4fa3
    fingerprint_components:
      contract: 97e5fcb6313f852584f2f042128ac1c9d294c22f93dcb4494c1dad0bf6048614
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
      - symbol_id: SYM-test-prolog-rpc-transport
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-prolog-rpc-process
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Sends J frames to a real SWI-Prolog server and checks that an unregistered method name, including one written as a Prolog goal, is refused while the process stays usable (rpc-transport.test.ts). A second suite drives PrologProcess.rpc against a recorded child to check its refusals, connection choice, malformed answers, overflow, lost process and timeout (rpc-process.test.ts). Reason not stated by a requester.
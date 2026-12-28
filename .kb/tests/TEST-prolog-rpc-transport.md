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
    receipt_id: PR-eb35ab8c829b78f31c1debb1
    test_id: TEST-prolog-rpc-transport
    scope: end_to_end
    outcome: passed
    code_snapshot: 32aa242f17c1a56fc337c04365ad6e34fac70e153a890648fb8a9c3e25415154
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-28T15:50:32.497Z'
    finished_at: '2026-12-28T16:26:51.266Z'
    artifact_digest: 760e287419c2217da4dd9797eb10d23bf1ebbb956cf18cd9d986e5b7803f82ae
    contract_hash: 97e5fcb6313f852584f2f042128ac1c9d294c22f93dcb4494c1dad0bf6048614
    binding_hash: 63b086bdcedb389c621d4431e0037c1dcad38def3ba813d36fdbda14b14ab06b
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
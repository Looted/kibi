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
    receipt_id: PR-a2752aabd95a3c4fc38f7da3
    test_id: TEST-prolog-rpc-transport
    scope: end_to_end
    outcome: passed
    code_snapshot: 623fd2acca5523b769a140a27c01b355696da3484d9d8da6f1c8229e1f2e449b
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-31T21:20:55.814Z'
    finished_at: '2026-12-31T21:48:22.097Z'
    artifact_digest: 29d88580a5e1875bdf4078c9fb24dd4fe53f5fdb1ab17936ce6c61cde01d4b99
    contract_hash: 97e5fcb6313f852584f2f042128ac1c9d294c22f93dcb4494c1dad0bf6048614
    binding_hash: 9c04f242b6b05508a5c01f52a1a7acf59e80f3eb5262df4278e804f2784af44d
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
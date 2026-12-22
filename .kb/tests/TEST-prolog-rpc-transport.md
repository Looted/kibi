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
---
Sends J frames to a real SWI-Prolog server and checks that an unregistered method name, including one written as a Prolog goal, is refused while the process stays usable (rpc-transport.test.ts). A second suite drives PrologProcess.rpc against a recorded child to check its refusals, connection choice, malformed answers, overflow, lost process and timeout (rpc-process.test.ts). Reason not stated by a requester.
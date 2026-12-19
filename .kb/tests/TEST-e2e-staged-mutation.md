---
title: Staged mutation check run as a process against staged changes in a throwaway clone
status: passing
tags:
  - ci
  - mutation
  - pre-commit
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-staged-mutation
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-18T16:02:27.821Z'
id: TEST-e2e-staged-mutation
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-83c5d4f5815ba8a90ff02137
    test_id: TEST-e2e-staged-mutation
    scope: end_to_end
    outcome: passed
    code_snapshot: 5c39f1d652dec327b65e463656d70447804a6472f3bde0b3bb7e5cc639e46c51
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-19T02:46:18.367Z'
    finished_at: '2026-12-19T02:46:39.260Z'
    artifact_digest: 4eb215d3c4bafb41d815189ad5e812d549e42af2aa4409ce5ea9dd646e8ba9a6
    contract_hash: 77b9c17ce1606ad334da5c1ea079e732ba652955acb0e4d84fec2c5fe7fe1e5e
    binding_hash: 5a3e5707ed440dd3a229f6dd3145b21652a6d5a6cdc8eab85d8f109863fe9009
    fingerprint: 1a21273081cbd45f807aebc265454ab227321215ccdd262e1d1800863280e88d
    fingerprint_components:
      contract: 77b9c17ce1606ad334da5c1ea079e732ba652955acb0e4d84fec2c5fe7fe1e5e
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
      - symbol_id: SYM-e2e-staged-mutation
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
# Test: staged mutation check, end to end

documentation/tests/e2e/staged-mutation.e2e.ts clones this repository to a temporary directory, links the installed dependencies, copies in this checkout's scripts/staged-mutation.ts and stryker.staged.conf.mjs, and runs the script as a process with real Stryker. It asserts: nothing staged and a document alone exit 0 in under two seconds with no Stryker report or sandbox; a new untested branch in packages/cli/src/decision-firmness.ts exits 1, lists survivors only on the changed line and leaves no sandbox; the same change with a 1 second limit exits 1 with a timeout message naming the module and leaves no process; KIBI_STAGED_MUTATION=0 exits 0 with a skip notice; a change to the module's own test file mutates the whole module and every mutant is killed. It takes about 20 seconds and removes the clone. A false pass would need the script to exit with the right code while mutating the wrong lines, which the changed-line assertion on the survivors guards against.
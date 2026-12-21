---
title: Journal file name limit tests
status: passing
priority: must
tags:
  - core
  - persistence
verification_scope: end_to_end
verification_perspective: internal
sourceFile: packages/core/tests/kb.plt
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-core-journal-file-name-fits
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-11-17T06:00:16.872Z'
id: TEST-core-journal-file-name-fits
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-78085491d639c0104e881e8f
    test_id: TEST-core-journal-file-name-fits
    scope: end_to_end
    outcome: passed
    code_snapshot: f7112977252d6ed0f2c3d48e4068a64352d2f6173ed72113503f8b83b10d61c0
    environment_hash: 114832ed09273138cf1b4fc0e28f03cc356725e7e240bccf0117e45557f6397a
    started_at: '2026-12-21T16:55:40.785Z'
    finished_at: '2026-12-21T17:01:45.589Z'
    artifact_digest: 9cd60b3e2cb715d5414859277fff03a24b3d16fb65cede51bcf9d8926c7869f9
    contract_hash: 391aa9bda0b7bcde826780fd1557a0080c66a35c4dd5cc864b5bb92a1400302c
    binding_hash: dbffc5c6e33e46382a0f041d35c1319470f48b9853f9ba9f0e86e81ff283b73f
    fingerprint: 2508fe2f020c67866ba0c28f1aff2f26234bbcee8ccc7c6e364293dbefc64b82
    fingerprint_components:
      contract: 391aa9bda0b7bcde826780fd1557a0080c66a35c4dd5cc864b5bb92a1400302c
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
      - symbol_id: SYM-test-core-journal-file-name-fits
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
The kb_storage_lane unit in packages/core/tests/kb.plt. The journal_graph_uri_* tests pin where journal_expected_graph_uri/2 switches from the file:// graph URI to the digest URI: at 247 encoded bytes for letters, `_`, punctuation (three bytes), a non-ASCII letter (three bytes) and a newline (six bytes). a_journaled_store_under_a_punctuated_path_saves_and_reloads attaches a journaled store whose file:// URI is at most 200 characters but whose encoded journal name is over 255 bytes, writes an entity, saves, detaches and reloads it; on the earlier 200-character rule this aborted SWI-Prolog. Run with `swipl -q -g 'run_tests(kb_storage_lane)' -t halt packages/core/tests/kb.plt`.
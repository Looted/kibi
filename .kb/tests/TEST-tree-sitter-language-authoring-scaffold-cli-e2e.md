---
title: Scaffold CLI creates a draft without modifying live language support
status: passing
text_ref: scripts/tests/scaffold-tree-sitter-language.test.mjs
verification_scope: end_to_end
verification_perspective: consumer
tags:
  - multilingual
  - tree-sitter
  - language-authoring
  - scaffold
  - e2e
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-tree-sitter-language-scaffold-draft-output
      target: default
  success_policy: all_required_first_attempt
id: TEST-tree-sitter-language-authoring-scaffold-cli-e2e
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-36bccbc1cda585973aaeccd6
    test_id: TEST-tree-sitter-language-authoring-scaffold-cli-e2e
    scope: end_to_end
    outcome: passed
    code_snapshot: cd7baa5f2f4b6f81356ca4dc77aaf129eeda591978cb5a17c4c79d1a8e628315
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T14:17:43.883Z'
    finished_at: '2026-12-25T14:17:44.465Z'
    artifact_digest: 3aeff5b17aaf1c606ae3a3a4073d154a0c634a8aaccfd2858b4791cda220e0d5
    contract_hash: d8493fae13afc1ee41a4d099883b25fc44f2acbce39b2f9b66acac0de875e980
    binding_hash: e228426aa19a21d2f6274c21cf890157eda8a1b348c16300c8846823483cd8c8
    fingerprint: 24107bce074e90e7c0883b3904cfdbb682a9a8d71d9b9cf375940a93958a51a0
    fingerprint_components:
      contract: d8493fae13afc1ee41a4d099883b25fc44f2acbce39b2f9b66acac0de875e980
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
      - symbol_id: SYM-test-tree-sitter-language-scaffold-draft-output
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
origin:
  kind: migration
  ref: 'kibi migrate v5->v6 Maintainer decision, 2026-11-10, approving the entity context recovered from history in the KB gold-standard review (context batch 3): "Agree with batch 3 as well."'
  recorded_at: '2026-10-04T01:17:15.284Z'
---


## Context
The rebase left the scaffold requirement without a production symbol or end-to-end test. This test was added to prove that the CLI never touches live language support. Source: Commit "close the proof gaps left by the multilingual rebase".

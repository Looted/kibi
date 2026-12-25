---
title: Tree-sitter grammar packs are verified, refused when missing or modified, and named by kibi doctor
status: passing
tags:
  - plugin
  - multilingual
  - e2e
verification_scope: end_to_end
verification_perspective: consumer
origin:
  kind: agent
  recorded_at: '2026-10-31T17:56:17.578Z'
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-e2e-packed-tree-sitter-source-references
      target: default
  success_policy: all_required_first_attempt
id: TEST-kibi-tree-sitter-language-packs
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-bcbc4fbfdb41fd97e814c33b
    test_id: TEST-kibi-tree-sitter-language-packs
    scope: end_to_end
    outcome: passed
    code_snapshot: 657d53cdadccffc4da7a0ae8333b40ce8d518f96bb71db0382d7cc22e25388da
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-25T10:33:11.949Z'
    finished_at: '2026-12-25T10:34:31.507Z'
    artifact_digest: bd641ef4d1069c5f0d87ba3e22c2afc3e0758a37f195ed21a043e58132ca549d
    contract_hash: 666c46c3735bda5801924dbcc821974cfd32b70f230ed17b3aa333dc8a057bcf
    binding_hash: fb5aceaf671ba81c372264a4fb356b2e79d27a67e732e10e7dfe012b21fa1f2f
    fingerprint: d1bb1844a5f3b21915897be3766b565cb2aee442c7187e0b9bedb74ac5afbc67
    fingerprint_components:
      contract: 666c46c3735bda5801924dbcc821974cfd32b70f230ed17b3aa333dc8a057bcf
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
      - symbol_id: SYM-e2e-packed-tree-sitter-source-references
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Packs the CLI, kibi-plugin-treesitter and the kibi-lang grammar packs, installs the plugin into a polyglot service without packs and checks that a Go reference read is refused naming kibi-lang-go and that kibi doctor names kibi-lang-go at the pinned version; after installing the Go, Java, C# and Rust packs the reads are proved. packages/cli/tests/plugins/approved-source-consumer.test.ts runs a relocated approved plugin through the maintenance host: Go and Python without their packs are unsupported with the install line, and a Rust pack with one changed byte fails with TREESITTER_LANGUAGE_PACK_MISMATCH. packages/cli/tests/plugins/language-pack-suggestion.test.ts checks which packs doctor and init name and that the CLI pack table matches the plugin catalog. packages/cli/tests/plugins/language-pack-relevance.test.ts checks, in a generated grammar repository, that generated files count toward a pack only when the KB names them, that declined packs are never suggested, that a declined or generated file without its pack gets a whole-file review while a hand-written one still blocks, and that a commit cannot decline the pack of the source it changes. packages/cli/tests/commands/check-staged-generated.test.ts runs kibi check --staged in a fresh repository: symbols of a file that the committed .gitattributes, kibi.generatedPaths or the committed generator header marks generated need no requirement link, a negated pattern and a mark added in the same change keep the check, and a generated file .kb/symbols.yaml names stays fully checked.
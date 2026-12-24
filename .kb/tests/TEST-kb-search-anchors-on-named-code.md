---
title: kb_search anchors on the code a question names tests
status: passing
priority: should
tags:
  - search
verification_scope: end_to_end
verification_perspective: internal
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-kb-search-anchors-unit
      target: default
    - symbol_id: SYM-test-packed-search-source-anchors
      target: default
  success_policy: all_required_first_attempt
origin:
  kind: agent
  recorded_at: '2026-12-11T14:25:09.648Z'
id: TEST-kb-search-anchors-on-named-code
type: test
proof_receipts:
  - version: kibi.proof-receipt.v2
    receipt_id: PR-40ec37a9de69bc51125780a3
    test_id: TEST-kb-search-anchors-on-named-code
    scope: end_to_end
    outcome: passed
    code_snapshot: 64a062107979b17e36965dc907f9940d433b62428f04561a2ea9bbd5fce16089
    environment_hash: 6cc12bd2fec15dad69d6dc23d8b4b43c178ccac5c1d2205b2f3d064c00c8d760
    started_at: '2026-12-24T04:45:34.271Z'
    finished_at: '2026-12-24T05:05:38.551Z'
    artifact_digest: 6dcae24450e9309c059eab966fba271a767424beae93207a08cd95f623c82cde
    contract_hash: 3982ae9ccfed6f007fde54a9f6b64d7de8ca0ad35caf87d154ba17fdc4aa5670
    binding_hash: c4888658b3d7dc5fad2f0d9f65744d8bc4ffe7357cd8f7bbed211bb26cbb61fb
    fingerprint: 6e12296b86355a1fc632b17c6dbc355cd7b16d0a7bb0757f294fed4fb3f0b4d5
    fingerprint_components:
      contract: 3982ae9ccfed6f007fde54a9f6b64d7de8ca0ad35caf87d154ba17fdc4aa5670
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
      - symbol_id: SYM-test-kb-search-anchors-unit
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
      - symbol_id: SYM-test-packed-search-source-anchors
        target: default
        outcome: passed
        binding: aggregate_run
        attempts:
          status: unavailable
    kind: e2e
    evidence_level: tested
---
Unit tests write a knowledge base with symbols and requirements into a temporary workspace and drive executeSearch: a symbol written as a call, in backticks or as camelCase, and a file path each anchor the search; a plain word, an unknown name and an unknown file anchor nothing; a name in several files is ambiguous unless a file is named; sourceLocations a caller passes are never replaced; and a question that names a symbol returns the same cards as one that passes the file as sourceLocations. A packed end-to-end test runs the same search over the installed CLI and the MCP server and compares them. A false pass would be a search that matches the symbol only by its words, so the unit test compares the cards with and without sourceLocations.
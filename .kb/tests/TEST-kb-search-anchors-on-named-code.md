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
    receipt_id: PR-6cb8c4b5b1d48227fcb9bbef
    test_id: TEST-kb-search-anchors-on-named-code
    scope: end_to_end
    outcome: passed
    code_snapshot: afe5905de48c7d4f044f833e6b228f736096366a76f45ed733c4e73e876dc979
    environment_hash: 706cc4b3a09461713e9b5f9322b745f0ff9efde3e1a78b85f7ca1a67475b6988
    started_at: '2026-12-17T03:26:47.572Z'
    finished_at: '2026-12-17T04:10:43.983Z'
    artifact_digest: 0da8ae1c2c62790bf55c6327176017fef09ee10d993291cdf5cfe63f11479bd3
    contract_hash: 3982ae9ccfed6f007fde54a9f6b64d7de8ca0ad35caf87d154ba17fdc4aa5670
    binding_hash: 960ebf39ce2bb8c34765255f1ef88d0e232bb8215f07dcddfe00d370233b6dd0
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
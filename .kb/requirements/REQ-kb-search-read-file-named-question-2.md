---
title: kb_search must read a file named in the question as a path when its directories or file name…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-18T12:55:00.345Z'
rationale: A question naming src/zażółć.ts anchored on nothing because the path pattern knew only ASCII word characters.
semantic_text: kb_search must read a file named in the question as a path when its directories or file name contain letters or digits outside ASCII.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c836e69598ce746d8f94f7e0473cb30259ba66f9cfa00a9ab645463be4d854c0
semantic_inventory:
  - claim_key: CLAIM-E5D4BEF2B2E64EEF
    claim_text: kb_search must read a file named in the question as a path when its directories or file name contain letters or digits outside ASCII
    role: normative
    status: missing
    span:
      start: 0
      end: 132
    subjects:
      - kibi.search.non_ascii_path
logic_claims:
  - CLAIM-E5D4BEF2B2E64EEF
id: REQ-kb-search-read-file-named-question-2
type: req
---
kb_search must read a file named in the question as a path when its directories or file name contain letters or digits outside ASCII.

## Context

A question naming src/zażółć.ts anchored on nothing because the path pattern knew only ASCII word characters.

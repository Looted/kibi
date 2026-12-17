---
title: kb_search must read a file named in the question by absolute path or with backslash separators as…
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:05.289Z'
rationale: A question naming a file by absolute or Windows-style path did not anchor to that file.
semantic_text: kb_search must read a file named in the question by absolute path or with backslash separators as the same repository-relative file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8cf2028f2f7faf7637498f4b6625b98ef8eb4846835dd2537e7181c39ff3ba71
semantic_inventory:
  - claim_key: CLAIM-0C6E8732D5CE3787
    claim_text: kb_search must read a file named in the question by absolute path or with backslash separators as the same repository-relative file
    role: normative
    status: modeled
    span:
      start: 0
      end: 131
    subjects:
      - kibi.search.path_anchor
logic_claims:
  - CLAIM-0C6E8732D5CE3787
id: REQ-kb-search-read-file-named-question
type: req
required_evidence: tested
---
kb_search must read a file named in the question by absolute path or with backslash separators as the same repository-relative file.

## Context

A question naming a file by absolute or Windows-style path did not anchor to that file.

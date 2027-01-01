---
title: kb_search must read a file named in the question by absolute path, with backslash separators, or with letters or digits outside ASCII in its path as the same repository-relative file
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-17T08:10:05.289Z'
rationale: A question naming a file by absolute, Windows-style or non-ASCII path did not anchor to that file.
semantic_text: kb_search must read a file named in the question by absolute path, with backslash separators, or with letters or digits outside ASCII in its path as the same repository-relative file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1eddb425b788cab907c6c42e0d23bdcd33a21e5abaa6faef294dc8139f468c44
semantic_inventory:
  - claim_key: CLAIM-D4A2878E8D9EB8D4
    claim_text: kb_search must read a file named in the question by absolute path, with backslash separators, or with letters or digits outside ASCII in its path as the same repository-relative file
    role: normative
    status: modeled
    span:
      start: 0
      end: 182
    subjects:
      - kibi.search.path_anchor
logic_claims:
  - CLAIM-D4A2878E8D9EB8D4
id: REQ-kb-search-read-file-named-question
type: req
required_evidence: tested
---
kb_search must read a file named in the question by absolute path, with backslash separators, or with letters or digits outside ASCII in its path as the same repository-relative file.

## Context

A question naming a file by absolute, Windows-style or non-ASCII path did not anchor to that file.

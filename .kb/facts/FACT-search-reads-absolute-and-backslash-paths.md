---
title: Every absolute-path or backslash-separated file named in a question is read as the repository-relative file
status: active
fact_kind: property_value
subject_key: kibi.search.path_anchor
property_key: named_path_forms_not_read_as_repository_file
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-17T02:00:47.495Z'
tags:
  - lane:strict
  - fact:property_value
text_ref: REQ-kb-search-read-file-named-question
claim_key: CLAIM-D4A2878E8D9EB8D4
claim_text: kb_search must read a file named in the question by absolute path, with backslash separators, or with letters or digits outside ASCII in its path as the same repository-relative file
id: FACT-search-reads-absolute-and-backslash-paths
type: fact
---

---
title: Spellings of one workspace file that give a different record or verdict
status: active
fact_kind: property_value
subject_key: kibi.write_file_paths
property_key: spellings_of_one_workspace_file_with_different_results
operator: eq
value_type: int
claim_key: CLAIM-A3C965EFF2D4C58D
claim_text: 'A write that takes a file path must treat ./src/a.ts and src\a.ts as the one file src/a.ts: kb_upsert records a symbol''s sourceFile, a proof contract''s witness path and a proof binding''s source_file in that plain form, and kb_author_impact_review and kb_record also accept an absolute path inside the workspace for it'
text_ref: REQ-write-takes-file-path-treat-src
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-write-takes-file-path-treat-src
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-20T00:25:58.573Z'
id: FACT-write-file-paths-spellings-differ
type: fact
---

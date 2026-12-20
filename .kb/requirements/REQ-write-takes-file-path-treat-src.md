---
title: A write that takes a file path reads ./src/a.ts and src\a.ts as the one file src/a.ts
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-20
  recorded_at: '2026-12-20T06:41:50.380Z'
rationale: A path spelled another way was written verbatim into .kb/symbols.yaml, refused as 'not in the captured review inventory', or handed to kb_check as a file it could not scope to, so the same call gave different records and verdicts by how a path was typed; a witness path outside the workspace made proof freshness read a file that exists on one machine only. REQ-symbol-sourcefile-workspace-confinement still refuses an absolute symbol sourceFile.
semantic_text: 'A write that takes a file path must treat ./src/a.ts and src\a.ts as the one file src/a.ts: kb_upsert records a symbol''s sourceFile, a proof contract''s witness path and a proof binding''s source_file in that plain form, and kb_author_impact_review and kb_record also accept an absolute path inside the workspace for it. A proof contract path that is absolute or leaves the workspace must be refused, not written.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 4bd6e4692a0be14058b3a8be0aeb90fc04bd4f7f2780c16862e6d5f69c300256
semantic_inventory:
  - claim_key: CLAIM-A3C965EFF2D4C58D
    claim_text: 'A write that takes a file path must treat ./src/a.ts and src\a.ts as the one file src/a.ts: kb_upsert records a symbol''s sourceFile, a proof contract''s witness path and a proof binding''s source_file in that plain form, and kb_author_impact_review and kb_record also accept an absolute path inside the workspace for it'
    role: normative
    status: modeled
    span:
      start: 0
      end: 317
  - claim_key: CLAIM-A9C005AB3487D8DF
    claim_text: A proof contract path that is absolute or leaves the workspace must be refused, not written
    role: normative
    status: modeled
    span:
      start: 319
      end: 410
logic_claims:
  - CLAIM-A3C965EFF2D4C58D
  - CLAIM-A9C005AB3487D8DF
id: REQ-write-takes-file-path-treat-src
type: req
required_evidence: tested
---
A write that takes a file path must treat ./src/a.ts and src\a.ts as the one file src/a.ts: kb_upsert records a symbol's sourceFile, a proof contract's witness path and a proof binding's source_file in that plain form, and kb_author_impact_review and kb_record also accept an absolute path inside the workspace for it. A proof contract path that is absolute or leaves the workspace must be refused, not written.

## Context

A path spelled another way was written verbatim into .kb/symbols.yaml, refused as 'not in the captured review inventory', or handed to kb_check as a file it could not scope to, so the same call gave different records and verdicts by how a path was typed; a witness path outside the workspace made proof freshness read a file that exists on one machine only. REQ-symbol-sourcefile-workspace-confinement still refuses an absolute symbol sourceFile.

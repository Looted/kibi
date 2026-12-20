---
title: A write that takes a file path must treat ./src/a.ts, src\a.ts and an absolute path inside the…
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-20T00:18:01.950Z'
rationale: A path spelled another way was written verbatim into .kb/symbols.yaml, refused as 'not in the captured review inventory', or handed to kb_check as a file it could not scope to, so the same call gave different records and verdicts by how a path was typed; a witness path outside the workspace made proof freshness read a file that exists on one machine only. REQ-symbol-sourcefile-workspace-confinement still refuses an absolute symbol sourceFile.
semantic_text: 'A write that takes a file path must treat ./src/a.ts, src\a.ts and an absolute path inside the workspace as the one file src/a.ts: kb_upsert records a symbol''s sourceFile, a proof contract''s witness path and a proof binding''s source_file in that plain form, kb_author_impact_review matches decisions to the captured files by it, and kb_record asks kb_check for it. A proof contract path that is absolute or leaves the workspace must be refused, not written.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d12160b92207c3ca2617a54f1561f2505112edd8e2b433d465316acd4707c999
semantic_inventory:
  - claim_key: CLAIM-B862AC3BB52FD1A8
    claim_text: 'A write that takes a file path must treat ./src/a.ts, src\a.ts and an absolute path inside the workspace as the one file src/a.ts: kb_upsert records a symbol''s sourceFile, a proof contract''s witness path and a proof binding''s source_file in that plain form, kb_author_impact_review matches decisions to the captured files by it, and kb_record asks kb_check for it'
    role: normative
    status: modeled
    span:
      start: 0
      end: 363
  - claim_key: CLAIM-A9C005AB3487D8DF
    claim_text: A proof contract path that is absolute or leaves the workspace must be refused, not written
    role: normative
    status: modeled
    span:
      start: 365
      end: 456
logic_claims:
  - CLAIM-B862AC3BB52FD1A8
  - CLAIM-A9C005AB3487D8DF
id: REQ-write-takes-file-path-treat-src
type: req
---
A write that takes a file path must treat ./src/a.ts, src\a.ts and an absolute path inside the workspace as the one file src/a.ts: kb_upsert records a symbol's sourceFile, a proof contract's witness path and a proof binding's source_file in that plain form, kb_author_impact_review matches decisions to the captured files by it, and kb_record asks kb_check for it. A proof contract path that is absolute or leaves the workspace must be refused, not written.

## Context

A path spelled another way was written verbatim into .kb/symbols.yaml, refused as 'not in the captured review inventory', or handed to kb_check as a file it could not scope to, so the same call gave different records and verdicts by how a path was typed; a witness path outside the workspace made proof freshness read a file that exists on one machine only. REQ-symbol-sourcefile-workspace-confinement still refuses an absolute symbol sourceFile.

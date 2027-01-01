---
title: kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with backslashes, or as an absolute path inside the workspace as the same workspace-relative file
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T12:53:24.622Z'
rationale: 'A path spelled ./src/a.ts or src\a.ts matched nothing: kb_query answered no entities and kb_check scoped to nothing and hid its findings behind an omitted count.'
semantic_text: kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with backslashes, or as an absolute path inside the workspace as the same workspace-relative file.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: b2f8f4f14b2be3368feaf267e7c9809f455d6734a23699fef22d253a37ac380a
semantic_inventory:
  - claim_key: CLAIM-E7621FC9A0D54D1C
    claim_text: kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with backslashes, or as an absolute path inside the workspace as the same workspace-relative file
    role: normative
    status: modeled
    span:
      start: 0
      end: 186
    subjects:
      - kibi.query.source_file_spelling
logic_claims:
  - CLAIM-E7621FC9A0D54D1C
id: REQ-kb-query-sourcefile-kb-check-sourcefiles
type: req
required_evidence: tested
---
kb_query sourceFile and kb_check sourceFiles must read a file written with a leading ./, with backslashes, or as an absolute path inside the workspace as the same workspace-relative file.

## Context

A path spelled ./src/a.ts or src\a.ts matched nothing: kb_query answered no entities and kb_check scoped to nothing and hid its findings behind an omitted count.

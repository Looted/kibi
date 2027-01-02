---
title: kibi check --staged must judge a source file that a change replaces by a directory as the removal of the file, and analyse source text without reading the working tree
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T12:56:39.980Z'
rationale: The base analysis opened the path on disk, found a directory and failed, so the commit was blocked with 'Source analysis failed' where a plain delete passes.
semantic_text: kibi check --staged must judge a source file that a change replaces by a directory as the removal of the file, and analyse source text without reading the working tree.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 224b3b2db0a059b16163deeabd00a95139c48ad51aa106a6ed3ab5142073ef53
semantic_inventory:
  - claim_key: CLAIM-AACD79BC46BD8D7B
    claim_text: kibi check --staged must judge a source file that a change replaces by a directory as the removal of the file, and analyse source text without reading the working tree
    role: normative
    status: modeled
    span:
      start: 0
      end: 167
    subjects:
      - kibi.staged.directory_replacement
logic_claims:
  - CLAIM-AACD79BC46BD8D7B
id: REQ-kibi-check-staged-judge-source-file
type: req
required_evidence: tested
---
kibi check --staged must judge a source file that a change replaces by a directory as the removal of the file, and analyse source text without reading the working tree.

## Context

The base analysis opened the path on disk, found a directory and failed, so the commit was blocked with 'Source analysis failed' where a plain delete passes.

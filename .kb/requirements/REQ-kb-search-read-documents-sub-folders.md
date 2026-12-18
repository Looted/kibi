---
title: kb_search must read the documents in sub-folders of a lane directory under .kb as sync does
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T12:55:50.538Z'
rationale: Sync, check and query take .kb/requirements/team/REQ-x.md, but search listed only the files directly under the lane and never found it.
semantic_text: kb_search must read the documents in sub-folders of a lane directory under .kb as sync does.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c914f88830e927fcc62a574916e611574256c20a623f4be77f06ac574fdc7548
semantic_inventory:
  - claim_key: CLAIM-CEC70489B5B080C0
    claim_text: kb_search must read the documents in sub-folders of a lane directory under .kb as sync does
    role: normative
    status: modeled
    span:
      start: 0
      end: 91
    subjects:
      - kibi.search.lane_subfolders
logic_claims:
  - CLAIM-CEC70489B5B080C0
id: REQ-kb-search-read-documents-sub-folders
type: req
required_evidence: tested
---
kb_search must read the documents in sub-folders of a lane directory under .kb as sync does.

## Context

Sync, check and query take .kb/requirements/team/REQ-x.md, but search listed only the files directly under the lane and never found it.

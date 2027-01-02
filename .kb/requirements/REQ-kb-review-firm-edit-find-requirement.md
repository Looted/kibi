---
title: kb_review_firm_edit must find a requirement by its id wherever its document lives under .kb/requirements, whatever the file name or sub-folder
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-20
  recorded_at: '2026-12-20T06:41:48.016Z'
rationale: The knowledge base keys a document by the id in its front matter, and sync, check and kb_search read documents under any file name and in lane sub-folders. kb_review_firm_edit looked only for .kb/requirements/<id>.md, so on a repository whose requirements sit under another stem or in a team folder it refused every verdict with 'is not a requirement in .kb/requirements' and the commit gate stayed closed.
semantic_text: kb_review_firm_edit must find a requirement by its id wherever its document lives under .kb/requirements, whatever the file name or sub-folder.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ba57d1bcbd3224c2aad99e1e3af998349026fa05cb0da38fbdb65f934ce2e14b
semantic_inventory:
  - claim_key: CLAIM-DD16E5DED2A02643
    claim_text: kb_review_firm_edit must find a requirement by its id wherever its document lives under .kb/requirements, whatever the file name or sub-folder
    role: normative
    status: modeled
    span:
      start: 0
      end: 142
logic_claims:
  - CLAIM-DD16E5DED2A02643
id: REQ-kb-review-firm-edit-find-requirement
type: req
required_evidence: tested
---
kb_review_firm_edit must find a requirement by its id wherever its document lives under .kb/requirements, whatever the file name or sub-folder.

## Context

The knowledge base keys a document by the id in its front matter, and sync, check and kb_search read documents under any file name and in lane sub-folders. kb_review_firm_edit looked only for .kb/requirements/<id>.md, so on a repository whose requirements sit under another stem or in a team folder it refused every verdict with 'is not a requirement in .kb/requirements' and the commit gate stayed closed.

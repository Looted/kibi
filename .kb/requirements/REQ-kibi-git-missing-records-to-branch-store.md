---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: c7076280b87b51de7baa05c74b12c3dbb01c8e9a250e8171b38261d1a461951e
logic_claims:
  - CLAIM-03041D959D1BBB80
title: In a Git repository where no Git executable can be found, Kibi must record to the store…
status: open
priority: must
required_evidence: tested
tags:
  - vcs
  - cli
  - mcp
  - branching
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:31:43.761Z'
rationale: 'Kibi adds as little friction as possible: when the repository files say which branch is checked out, a missing Git is no reason to stop recording, and the knowledge stays on the branch it belongs to.'
semantic_text: In a Git repository where no Git executable can be found, Kibi must record to the store of the branch that the repository files name when those files also list what Git tracks.
semantic_inventory:
  - claim_key: CLAIM-03041D959D1BBB80
    claim_text: In a Git repository where no Git executable can be found, Kibi must record to the store of the branch that the repository files name when those files also list what Git tracks
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
firmness: firm
id: REQ-kibi-git-missing-records-to-branch-store
type: req
---
In a Git repository where no Git executable can be found, Kibi must record to the store of the branch that the repository files name when those files also list what Git tracks.

## Context

Kibi adds as little friction as possible: when the repository files say which branch is checked out, a missing Git is no reason to stop recording, and the knowledge stays on the branch it belongs to.

## Source

> Approved on 2027-01-01: "Yes"
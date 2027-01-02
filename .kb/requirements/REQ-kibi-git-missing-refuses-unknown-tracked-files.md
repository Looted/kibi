---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 89670683987f99619f29c8e912a6217acf15ebac21efc34592f947ac2f63b33a
logic_claims:
  - CLAIM-D876811C85588C54
title: In a Git repository where no Git executable can be found, Kibi must refuse with…
status: open
priority: must
required_evidence: tested
tags:
  - vcs
  - cli
  - mcp
  - branching
origin:
  kind: agent
  ref: 'Chosen while building the approved fallback: the tracked-file list comes from the index, and disk contents are no substitute for it.'
  recorded_at: '2027-01-01T13:31:59.186Z'
rationale: Compiling every file on disk would put untracked drafts into the branch store, so an index Kibi cannot read leaves no safe input.
semantic_text: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read what Git tracks from the repository index.
semantic_inventory:
  - claim_key: CLAIM-D876811C85588C54
    claim_text: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read what Git tracks from the repository index
    role: normative
    status: modeled
    span:
      start: 0
      end: 159
id: REQ-kibi-git-missing-refuses-unknown-tracked-files
type: req
---
In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read what Git tracks from the repository index.

## Context

Compiling every file on disk would put untracked drafts into the branch store, so an index Kibi cannot read leaves no safe input.
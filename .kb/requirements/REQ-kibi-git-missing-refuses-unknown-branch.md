---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ca42258563801c6432fef1c64354d9bcd95ba29e6d86232d4d0bfb60bacf1bc2
logic_claims:
  - CLAIM-00673E806185C297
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
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T13:31:51.346Z'
rationale: A guessed branch would record knowledge on the wrong branch or split it across two stores.
semantic_text: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read the checked-out branch from the repository files for certain.
semantic_inventory:
  - claim_key: CLAIM-00673E806185C297
    claim_text: In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read the checked-out branch from the repository files for certain
    role: normative
    status: modeled
    span:
      start: 0
      end: 178
firmness: firm
id: REQ-kibi-git-missing-refuses-unknown-branch
type: req
---
In a Git repository where no Git executable can be found, Kibi must refuse with GIT_NOT_AVAILABLE when it cannot read the checked-out branch from the repository files for certain.

## Context

A guessed branch would record knowledge on the wrong branch or split it across two stores.

## Source

> Approved on 2027-01-01: "Yes"
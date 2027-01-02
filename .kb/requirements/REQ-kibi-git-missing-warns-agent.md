---
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 1f90080f973b4c240acade1b60e934376dc794c1bbdc80f072ec7425e56e50af
logic_claims:
  - CLAIM-4AABC80CB24C2898
title: In a Git repository where no Git executable can be found, Kibi must warn the agent how…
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
  recorded_at: '2027-01-01T13:32:15.019Z'
rationale: The agent runs Kibi, so it can fix PATH itself or ask the person once whether to install Git.
semantic_text: In a Git repository where no Git executable can be found, Kibi must warn the agent how to restore Git.
semantic_inventory:
  - claim_key: CLAIM-4AABC80CB24C2898
    claim_text: In a Git repository where no Git executable can be found, Kibi must warn the agent how to restore Git
    role: normative
    status: modeled
    span:
      start: 0
      end: 101
firmness: firm
id: REQ-kibi-git-missing-warns-agent
type: req
---
In a Git repository where no Git executable can be found, Kibi must warn the agent how to restore Git.

## Context

The agent runs Kibi, so it can fix PATH itself or ask the person once whether to install Git.

## Source

> Approved on 2027-01-01: "Yes"
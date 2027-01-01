---
title: Before Kibi treats Git as missing, it must look for a Git executable in the usual install…
status: open
firmness: firm
origin:
  kind: human
  ref: 'Approved on 2027-01-01: "Yes"'
  approved_by: maintainer
  recorded_at: '2027-01-01T10:36:01.158Z'
rationale: A Git installed after the terminal or app started is not on its PATH yet; Kibi should not refuse or make the person fix the PATH when it can find Git itself, so Kibi adds as little friction as possible.
semantic_text: Before Kibi treats Git as missing, it must look for a Git executable in the usual install locations outside PATH, and use it when it answers `git --version`.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3c49cc9d2f24513cbc26e2f76bd80fb796cd89e2c6145bd1abb55a3e4d7e3227
semantic_inventory:
  - claim_key: CLAIM-5F868DAFD9374B0F
    claim_text: Before Kibi treats Git as missing, it must look for a Git executable in the usual install locations outside PATH, and use it when it answers `git --version`
    role: normative
    status: modeled
    span:
      start: 0
      end: 156
logic_claims:
  - CLAIM-5F868DAFD9374B0F
id: REQ-before-kibi-treats-git-missing-look
type: req
priority: must
required_evidence: tested
tags:
  - cli
  - mcp
  - vcs
---
Before Kibi treats Git as missing, it must look for a Git executable in the usual install locations outside PATH, and use it when it answers `git --version`.

## Context

A Git installed after the terminal or app started is not on its PATH yet; Kibi should not refuse or make the person fix the PATH when it can find Git itself, so Kibi adds as little friction as possible.

## Source

> Approved on 2027-01-01: "Yes"

---
title: ZCode Advisory Enforcement Boundary v1
status: open
priority: must
tags:
  - zcode
  - enforcement
  - boundary
semantic_text: |-
  The kibi-zcode adapter's asset scope is declarative plugin assets.

  The kibi-zcode adapter's lifecycle-hook scope is advisory.

  When kibi-zcode is installed and enabled, each of its outputs must remain advisory.

  When kibi-zcode is installed and enabled, it must not write directly to .kb.

  When kibi-zcode is installed and enabled, it must not replace MCP tooling behavior.

  Apart from refusing a call that opens a pull request or marks one ready while an assumption is open, which is also its one output that is not advisory, the kibi-zcode adapter must not provide a hard enforcement gate.

  Kibi git hooks installed by kibi init must remain the hard enforcement gate.
logic_claims:
  - CLAIM-9DCD587219E400A4
  - CLAIM-83021AF2E8801882
  - CLAIM-56B43A58B68CEDA1
  - CLAIM-E85FAAA6BC1CD2BF
  - CLAIM-A06F5E6FD38C24EE
  - CLAIM-B9C6B5969EB4569B
  - CLAIM-E4C1D85972D18D64
semantic_clauses:
  - The kibi-zcode adapter's asset scope is declarative plugin assets
  - The kibi-zcode adapter's lifecycle-hook scope is advisory
  - When kibi-zcode is installed and enabled, each of its outputs must remain advisory
  - When kibi-zcode is installed and enabled, it must not write directly to .kb
  - When kibi-zcode is installed and enabled, it must not replace MCP tooling behavior
  - Apart from refusing a call that opens a pull request or marks one ready while an assumption is open, which is also its one output that is not advisory, the kibi-zcode adapter must not provide a hard enforcement gate
  - Kibi git hooks installed by kibi init must remain the hard enforcement gate
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3e70079fa7bf3588c007f554f0ecd4bc2bc6f01e5a038451c3872dd56eb83c6b
semantic_inventory:
  - claim_key: CLAIM-9DCD587219E400A4
    claim_text: The kibi-zcode adapter's asset scope is declarative plugin assets
    role: descriptive
    status: modeled
    span:
      start: 0
      end: 65
  - claim_key: CLAIM-83021AF2E8801882
    claim_text: The kibi-zcode adapter's lifecycle-hook scope is advisory
    role: descriptive
    status: modeled
    span:
      start: 68
      end: 125
  - claim_key: CLAIM-56B43A58B68CEDA1
    claim_text: When kibi-zcode is installed and enabled, each of its outputs must remain advisory
    role: condition
    status: modeled
    span:
      start: 128
      end: 210
  - claim_key: CLAIM-E85FAAA6BC1CD2BF
    claim_text: When kibi-zcode is installed and enabled, it must not write directly to .kb
    role: condition
    status: modeled
    span:
      start: 213
      end: 288
  - claim_key: CLAIM-A06F5E6FD38C24EE
    claim_text: When kibi-zcode is installed and enabled, it must not replace MCP tooling behavior
    role: condition
    status: modeled
    span:
      start: 291
      end: 373
  - claim_key: CLAIM-B9C6B5969EB4569B
    claim_text: Apart from refusing a call that opens a pull request or marks one ready while an assumption is open, which is also its one output that is not advisory, the kibi-zcode adapter must not provide a hard enforcement gate
    role: exception
    status: modeled
    span:
      start: 376
      end: 591
    subjects:
      - zcode.kibi_adapter
  - claim_key: CLAIM-E4C1D85972D18D64
    claim_text: Kibi git hooks installed by kibi init must remain the hard enforcement gate
    role: normative
    status: modeled
    span:
      start: 594
      end: 669
id: REQ-zcode-advisory-enforcement-boundary-v1
type: req
origin:
  kind: agent
  ref: Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.
  recorded_at: '2026-12-25T13:41:11.574Z'
firmness: default
required_evidence: tested
---
The kibi-zcode adapter's asset scope is declarative plugin assets.

The kibi-zcode adapter's lifecycle-hook scope is advisory.

When kibi-zcode is installed and enabled, each of its outputs must remain advisory.

When kibi-zcode is installed and enabled, it must not write directly to .kb.

When kibi-zcode is installed and enabled, it must not replace MCP tooling behavior.

Apart from refusing a call that opens a pull request or marks one ready while an assumption is open, which is also its one output that is not advisory, the kibi-zcode adapter must not provide a hard enforcement gate.

Kibi git hooks installed by kibi init must remain the hard enforcement gate.

## Why
The ZCode plugin copies the Codex adapter's model: its hooks only advise, and hard enforcement stays with the `kibi check --staged` Git hook. That way one gate works the same in every harness. Source: PR 251, "hook-runner".

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Source

> Follows from the statement Piotr approved on "Approve both as worded", 2026-12-25T11:59:17Z (card "Approve the assumption rule with the PR-opening gate, and the REQ-firm-requirement-contradicted change?"), recorded as REQ-assumption-on-contested-firm-requirement.

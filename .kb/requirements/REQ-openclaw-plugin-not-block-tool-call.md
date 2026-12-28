---
title: The OpenClaw plugin blocks no tool call but a pull request held by an open assumption
status: open
firmness: default
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-26T03:54:25.793Z'
  approved_by: Piotr
rationale: During work Kibi only warns the agent; the commit gate is what blocks. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.
semantic_text: The OpenClaw plugin must not block a tool call or ask for approval, except that it refuses a call that opens a pull request or marks one ready while an assumption is open.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 8971ab12e066f4e90f2159c4eaa70d6c4451c974ccc134e08099b75bc13b32db
semantic_inventory:
  - claim_key: CLAIM-148A4369D9ECBAFA
    claim_text: The OpenClaw plugin must not block a tool call or ask for approval, except that it refuses a call that opens a pull request or marks one ready while an assumption is open
    role: exception
    status: modeled
    span:
      start: 0
      end: 170
logic_claims:
  - CLAIM-148A4369D9ECBAFA
id: REQ-openclaw-plugin-not-block-tool-call
type: req
required_evidence: tested
---
The OpenClaw plugin must not block a tool call or ask for approval, except that it refuses a call that opens a pull request or marks one ready while an assumption is open.

## Context

During work Kibi only warns the agent; the commit gate is what blocks. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z

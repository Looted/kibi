---
title: The Pi extension only advises and stays out of other projects
status: open
priority: must
firmness: default
required_evidence: tested
semantic_text: The Pi extension must never block a tool call, except that it refuses a call that opens a pull request or marks one ready while an assumption is open, and must stay silent outside a Kibi workspace.
rationale: Only the commit gate blocks; a hook that stops a call halts a session nobody is watching, and Pi runs extensions in its own process, in any project. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-26T03:54:31.435Z'
  approved_by: Piotr
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: f0fc7784ba1cc42eda3c6282c2e64ab4944c0bb5aeeccc8c18d6d81752b5e2f9
semantic_inventory:
  - claim_key: CLAIM-739D5D8F96A798D6
    claim_text: The Pi extension must never block a tool call, except that it refuses a call that opens a pull request or marks one ready while an assumption is open, and must stay silent outside a Kibi workspace
    role: exception
    status: modeled
    span:
      start: 0
      end: 196
logic_claims:
  - CLAIM-739D5D8F96A798D6
id: REQ-pi-advisory-only
type: req
approved_by: maintainer
---
The Pi extension must never block a tool call, except that it refuses a call that opens a pull request or marks one ready while an assumption is open, and must stay silent outside a Kibi workspace.

## Context

Only the commit gate blocks; a hook that stops a call halts a session nobody is watching, and Pi runs extensions in its own process, in any project. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z

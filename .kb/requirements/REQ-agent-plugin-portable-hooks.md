---
title: Portable Agent Plugin hooks give requirement context and only hold a contested pull request
status: open
priority: must
firmness: default
required_evidence: tested
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-26T03:54:40.668Z'
  approved_by: Piotr
rationale: Clients that load only the portable plugin had skills and MCP but no requirement context. Hooks warn and do not block, so that a session without a person keeps running and the commit gate stays the one gate. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.
semantic_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call, except that they refuse a call that opens a pull request or marks one ready while an assumption is open.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3b9f61bb6937602eaf92583b09c5750d036774cbbfdd6af60e90a21dce6f4147
semantic_inventory:
  - claim_key: CLAIM-681DD246CD5FF917
    claim_text: In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call, except that they refuse a call that opens a pull request or marks one ready while an assumption is open
    role: exception
    status: modeled
    span:
      start: 0
      end: 348
logic_claims:
  - CLAIM-681DD246CD5FF917
id: REQ-agent-plugin-portable-hooks
type: req
approved_by: maintainer
---
In a Kibi workspace, the portable Agent Plugin hooks must give the agent the session brief, the rule note, the requirements behind the code a tool call read or changed, and one reminder before it stops, without approving or denying a tool call, except that they refuse a call that opens a pull request or marks one ready while an assumption is open.

## Context

Clients that load only the portable plugin had skills and MCP but no requirement context. Hooks warn and do not block, so that a session without a person keeps running and the commit gate stays the one gate. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z

---
title: The dsh plugin adds Kibi context, reminds once and only holds a contested pull request
status: open
priority: must
required_evidence: tested
semantic_text: In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results. The dsh plugin must remind an agent at most once per session before a turn ends. The dsh plugin must never deny a tool call or reject a step, except that it refuses a call that opens a pull request or marks one ready while an assumption is open.
rationale: "Only the commit gate blocks: Kibi hooks warn during work. AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open."
tags:
  - dsh
  - agent-hosts
origin:
  kind: agent
  ref: Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z
  recorded_at: '2026-12-26T03:54:36.392Z'
  approved_by: Piotr
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: ed95bac65448ffc126b745a6be45b8da0457e8da81ea022f39c1f593c70e0743
semantic_inventory:
  - claim_key: CLAIM-C73E1748B8FBF72A
    claim_text: In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results
    role: normative
    status: modeled
    span:
      start: 0
      end: 117
  - claim_key: CLAIM-67FAC05C2F2A5896
    claim_text: The dsh plugin must remind an agent at most once per session before a turn ends
    role: normative
    status: modeled
    span:
      start: 119
      end: 198
  - claim_key: CLAIM-71872CFCDF2F89A9
    claim_text: The dsh plugin must never deny a tool call or reject a step, except that it refuses a call that opens a pull request or marks one ready while an assumption is open
    role: exception
    status: modeled
    span:
      start: 200
      end: 363
logic_claims:
  - CLAIM-C73E1748B8FBF72A
  - CLAIM-67FAC05C2F2A5896
  - CLAIM-71872CFCDF2F89A9
id: REQ-dsh-hooks-advise-only
type: req
approved_by: maintainer
---
In a knowledge base that the installed Kibi can read the dsh plugin must add Kibi context to prompts and tool results. The dsh plugin must remind an agent at most once per session before a turn ends. The dsh plugin must never deny a tool call or reject a step, except that it refuses a call that opens a pull request or marks one ready while an assumption is open.

## Why

Only the commit gate blocks: Kibi hooks warn during work. AGENTS.md requires each feature to work in every agent host Kibi supports, and DeepSeek Harness gets Kibi through a plugin of its own. Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Why this changed

Piotr approved that every host's hook refuses to open a pull request while an assumption the person has not answered is open.

## Source

> Piotr chose "Approve all, four hosts refuse too" on the card "Approve the nine rule wordings and the PR refusal on the four advise-only hosts?", 2026-12-26T06:43:18Z

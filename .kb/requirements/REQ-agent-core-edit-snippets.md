---
title: Host edit snippets come from one shared builder and say what a current requirement must keep true and why
status: open
required_evidence: tested
priority: should
tags:
  - hooks
  - snippets
  - agent-core
  - claude
  - cursor
  - codex
  - zcode
  - opencode
semantic_text: Every Kibi host plugin must build its file knowledge snippet with the shared @getkibi/agent-core snippet builder. An edit snippet for a file that implements a current requirement must state up to two facts that the lead requirement links through constrains, requires_property, requires_predicate, or requires_rule as what it must keep true. An edit snippet for a file that implements a current requirement must name the ADR decision behind the lead requirement. A superseded, deprecated, or retired lead requirement must get no must-keep-true or decision lines. A read or search row must name only the requirement's id, firmness and title and the symbol that implements it. Each host must cap the shared snippet at its own size budget. Snippet grounding must read both the requirement's frontmatter links and its relationship shard records. The Codex and ZCode edit hooks must describe each requirement-linked file at most once per session.
semantic_clauses:
  - Every Kibi host plugin must build its file knowledge snippet with the shared @getkibi/agent-core snippet builder.
  - An edit snippet for a file that implements a current requirement must state up to two facts that the lead requirement links through constrains, requires_property, requires_predicate, or requires_rule as what it must keep true.
  - An edit snippet for a file that implements a current requirement must name the ADR decision behind the lead requirement.
  - A superseded, deprecated, or retired lead requirement must get no must-keep-true or decision lines.
  - A read or search row must name only the requirement's id, firmness and title and the symbol that implements it.
  - Each host must cap the shared snippet at its own size budget.
  - Snippet grounding must read both the requirement's frontmatter links and its relationship shard records.
  - The Codex and ZCode edit hooks must describe each requirement-linked file at most once per session.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d6b2ad0a031f23a4f0f8fb51133340a135fe0a14b2eac22b3b3cf4f94bae4cf0
semantic_inventory:
  - claim_key: CLAIM-5FFBE1398072DB69
    claim_text: Every Kibi host plugin must build its file knowledge snippet with the shared @getkibi/agent-core snippet builder
    role: normative
    status: modeled
    span:
      start: 0
      end: 112
  - claim_key: CLAIM-FEDC6C187AD0C1F7
    claim_text: An edit snippet for a file that implements a current requirement must state up to two facts that the lead requirement links through constrains, requires_property, requires_predicate, or requires_rule as what it must keep true
    role: normative
    status: modeled
    span:
      start: 114
      end: 339
  - claim_key: CLAIM-38E8C665D8CAA386
    claim_text: An edit snippet for a file that implements a current requirement must name the ADR decision behind the lead requirement
    role: normative
    status: modeled
    span:
      start: 341
      end: 460
  - claim_key: CLAIM-A91BB4C0E5B8CC6B
    claim_text: A superseded, deprecated, or retired lead requirement must get no must-keep-true or decision lines
    role: normative
    status: modeled
    span:
      start: 462
      end: 560
  - claim_key: CLAIM-811E8593D70C6DF4
    claim_text: A read or search row must name only the requirement's id, firmness and title and the symbol that implements it
    role: normative
    status: modeled
    span:
      start: 562
      end: 672
  - claim_key: CLAIM-A8B41A3ADA698846
    claim_text: Each host must cap the shared snippet at its own size budget
    role: normative
    status: modeled
    span:
      start: 674
      end: 734
  - claim_key: CLAIM-1296867D6F97CFFE
    claim_text: Snippet grounding must read both the requirement's frontmatter links and its relationship shard records
    role: normative
    status: modeled
    span:
      start: 736
      end: 839
  - claim_key: CLAIM-ADC3F363B8076F7A
    claim_text: The Codex and ZCode edit hooks must describe each requirement-linked file at most once per session
    role: normative
    status: modeled
    span:
      start: 841
      end: 939
logic_claims:
  - CLAIM-5FFBE1398072DB69
  - CLAIM-FEDC6C187AD0C1F7
  - CLAIM-38E8C665D8CAA386
  - CLAIM-A91BB4C0E5B8CC6B
  - CLAIM-811E8593D70C6DF4
  - CLAIM-A8B41A3ADA698846
  - CLAIM-1296867D6F97CFFE
  - CLAIM-ADC3F363B8076F7A
origin:
  kind: agent
  approved_by: maintainer
  recorded_at: '2026-10-04T02:42:12.402Z'
id: REQ-agent-core-edit-snippets
type: req
---
Every Kibi host plugin must build its file knowledge snippet with the shared @getkibi/agent-core snippet builder. An edit snippet for a file that implements a current requirement must state up to two facts that the lead requirement links through constrains, requires_property, requires_predicate, or requires_rule as what it must keep true. An edit snippet for a file that implements a current requirement must name the ADR decision behind the lead requirement. A superseded, deprecated, or retired lead requirement must get no must-keep-true or decision lines. A read or search row must name only the requirement's id, firmness and title and the symbol that implements it. Each host must cap the shared snippet at its own size budget. Snippet grounding must read both the requirement's frontmatter links and its relationship shard records. The Codex and ZCode edit hooks must describe each requirement-linked file at most once per session.

## Why this changed

Reads and searches now get compact requirement rows (REQ-hook-read-rows-in-view) instead of a read snippet with requirement and test lines; edit snippets are unchanged.

## Source

> Maintainer approval of the read and search hook statements built on the Nov 25 cost analysis, statement 1 of 6 (rows of id, firmness, title and implementing symbol): 'Approve all as worded'.

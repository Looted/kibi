---
title: OpenCode host events are converted into Codex-shaped events so evidence replay and scoring stay unchanged
status: open
priority: should
required_evidence: tested
tags:
  - skillopt
  - opencode
  - evaluation
  - host
semantic_text: Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged.
rationale: Evidence replay, leak scans and scoring read Codex-shaped events, so the OpenCode host's stream is converted instead of teaching them a second format. In this sentence, as in the parent, 'Its' is the OpenCode host's.
origin:
  kind: agent
  ref: 'Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".'
  approved_by: maintainer
  recorded_at: '2026-12-10T20:29:48.736Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 35409882353e992f04b73ec8e4fe72f39ada250e7408aea44fa5647963867f8a
semantic_inventory:
  - claim_key: CLAIM-CC477E7DDC65755F
    claim_text: Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged
    role: normative
    status: modeled
    span:
      start: 0
      end: 162
logic_claims:
  - CLAIM-CC477E7DDC65755F
id: REQ-skillopt-opencode-host-event-conversion
type: req
---
Its event stream, including host tool output and token usage, must be converted into Codex-shaped events so evidence replay, leak scans and scoring stay unchanged.

## Context

Evidence replay, leak scans and scoring read Codex-shaped events, so the OpenCode host's stream is converted instead of teaching them a second format. In this sentence, as in the parent, 'Its' is the OpenCode host's.

## Why this changed

The parent mixed event conversion with host routing, target-cell isolation and the revise step. Conversion is decided by one function and observed on its own, so it is its own requirement; the sentence is the parent's, verbatim.

## Source

> Operator request 2026-12-08: OpenCode as a third SkillOpt host. Split from REQ-skillopt-opencode-host by behavior after the broad-fanout review diagnostic on that requirement. Statement approved as written on 2026-12-10: "Approve all three".

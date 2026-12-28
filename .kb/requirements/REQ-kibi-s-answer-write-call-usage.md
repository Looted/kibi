---
title: A refused write shows <redacted> in place of each secret
status: open
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-26T02:38:44.103Z'
  ref: 'Approved as written on 2026-12-26: "When Kibi refuses a write call, its message, its retry and its usage record must show <redacted> in place of each value it reads as a secret."'
  approved_by: maintainer
rationale: A refusal is read by an agent and kept in transcripts and usage logs, so a secret repeated there spreads past the call that carried it.
semantic_text: When Kibi refuses a write call, its message, its retry and its usage record must show <redacted> in place of each value it reads as a secret.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 05a2f0d5cdd71859e90565bf7e49051b97e4448be359ecd3f5a52f09074079c1
semantic_inventory:
  - claim_key: CLAIM-C229591DC9AFE1F6
    claim_text: When Kibi refuses a write call, its message, its retry
    role: condition
    status: modeled
    span:
      start: 0
      end: 54
  - claim_key: CLAIM-1EDE1DF161D39EF7
    claim_text: its usage record must show <redacted> in place of each value it reads as a secret
    role: normative
    status: modeled
    span:
      start: 59
      end: 140
logic_claims:
  - CLAIM-C229591DC9AFE1F6
  - CLAIM-1EDE1DF161D39EF7
id: REQ-kibi-s-answer-write-call-usage
type: req
required_evidence: tested
---
When Kibi refuses a write call, its message, its retry and its usage record must show <redacted> in place of each value it reads as a secret.

## Context

A refusal is read by an agent and kept in transcripts and usage logs, so a secret repeated there spreads past the call that carried it.

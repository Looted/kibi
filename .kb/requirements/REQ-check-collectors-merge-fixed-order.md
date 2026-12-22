---
title: A full check starts its collectors together and merges their findings in the fixed order of the rules
status: open
priority: must
required_evidence: tested
tags:
  - check
  - performance
origin:
  kind: agent
  ref: 'Measured on Kibi''s own repository: a warm full kibi check spent about 7 s in engine queries and about 7 s in TypeScript work that ran one collector after another, so the engine sat idle while TypeScript ran and TypeScript while the engine answered. Maintainer decision, 2026-12-19, approving the rule as worded: "Approve as worded".'
  approved_by: maintainer
  recorded_at: '2026-12-19T18:25:43.645Z'
semantic_text: kibi check and kb_check must run their independent collectors at the same time and must list the findings in the fixed order of the rules and report the failure of the first collector in that order, whichever collector finishes first.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d69244a401c54d0e834cf3e3459ccaffee21d29d61169f4116fc6374a3c1a8bc
semantic_inventory:
  - claim_key: CLAIM-B7E6C90B97F631EC
    claim_text: kibi check and kb_check must run their independent collectors at the same time and must list the findings in the fixed order of the rules and report the failure of the first collector in that order, whichever collector finishes first
    role: normative
    status: modeled
    span:
      start: 0
      end: 233
logic_claims:
  - CLAIM-B7E6C90B97F631EC
id: REQ-check-collectors-merge-fixed-order
type: req
---
kibi check and kb_check must run their independent collectors at the same time and must list the findings in the fixed order of the rules and report the failure of the first collector in that order, whichever collector finishes first.

## Why

The engine answers one query at a time, so a check that runs its collectors one after another leaves the engine idle while TypeScript parses sources and leaves TypeScript idle while the engine answers. Running them together overlaps the two, but only if the output stays what it was: findings in the same order and wording, and the same error when a collector fails.

## Context

executeCheck starts the collectors (long engine queries first), keeps each result at its place in the rule order when it merges them, waits for all of them before it fails, and reports the failure of the first in that order. The analysis cache users still run one after the other.

## Source

> Measured on Kibi's own repository: a warm full kibi check spent about 7 s in engine queries and about 7 s in TypeScript work that ran one collector after another, so the engine sat idle while TypeScript ran and TypeScript while the engine answered. Maintainer decision, 2026-12-19, approving the rule as worded: "Approve as worded".

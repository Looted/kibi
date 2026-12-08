---
title: Coverage reports the claim mutants no scenario kills
status: open
priority: should
tags:
  - proof
  - modeling
semantic_text: Kibi coverage must report claim mutants beside the edge cases of a typed numeric or set property claim that no fresh certificate proves. A surviving claim mutant must carry the assumption and expected outcome of a scenario that would kill it. A claim mutant must not change a requirement's proof status.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 88259fe86d55471d46f730e68add67271c90781a8cc82b59f2911717db25de70
semantic_inventory:
  - claim_key: CLAIM-67CA96916905C0D9
    claim_text: Kibi coverage must report claim mutants beside the edge cases of a typed numeric or set property claim that no fresh certificate proves
    role: normative
    status: modeled
    span:
      start: 0
      end: 135
  - claim_key: CLAIM-A90637B583742F19
    claim_text: A surviving claim mutant must carry the assumption and expected outcome of a scenario that would kill it
    role: normative
    status: modeled
    span:
      start: 137
      end: 241
  - claim_key: CLAIM-CE4055A7F0FAF52B
    claim_text: A claim mutant must not change a requirement's proof status
    role: normative
    status: modeled
    span:
      start: 243
      end: 302
logic_claims:
  - CLAIM-67CA96916905C0D9
  - CLAIM-A90637B583742F19
  - CLAIM-CE4055A7F0FAF52B
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08: report-only PR mutating numeric, set and string claims, with exact distinguishing inputs, judged on Kibi''s own KB before any gate'
  approved_by: maintainer
  recorded_at: '2026-12-08T18:32:49.551Z'
id: REQ-kibi-claim-mutant-report
type: req
required_evidence: tested
---
Kibi coverage must report claim mutants beside the edge cases of a typed numeric or set property claim that no fresh certificate proves. A surviving claim mutant must carry the assumption and expected outcome of a scenario that would kill it. A claim mutant must not change a requirement's proof status.

## Context

The edge cases of a typed claim are the value classes the claim itself names: the bound, the value past it, zero and one. A scenario suite can cover all of them and still pass a requirement that reads slightly differently, for example at most 5 read as fewer than 5 or exactly 5. Mutating the claim the way a slightly wrong requirement would read it (another comparison operator, the bound moved by one, another set operator, a member dropped) finds those readings. Kibi decides each mutant exactly: a mutant no value tells apart from the claim is equivalent; one a linked scenario tells apart is killed; the rest survive, each with the nearest value on which the two disagree and the outcome the claim predicts there, which is the scenario that would kill it. Claims a fresh certificate proves at code scope are decided already and are left out. The report is evidence for a later gate, so it does not change any status yet.

## Source

Maintainer decision, 2026-12-08: a report-only claim mutation spike over numeric and set claims, with exact distinguishing inputs, judged on Kibi's own knowledge base before any gate.

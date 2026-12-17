---
title: Coverage reports which tests observed each edge case and claim mutant
status: open
priority: should
tags:
  - proof
  - modeling
required_evidence: tested
semantic_text: Kibi must store the case witness observations a test records on that test's proof receipt. Kibi coverage must report which fresh passing tests observed an edge case or a surviving claim mutant of a typed property claim. Kibi coverage must report a case witness observation that contradicts the claim. A case witness must not change a requirement's proof status.
origin:
  kind: agent
  ref: 'Layer 4 of the claim-mutation design: report-only case witnesses, 2026-12-17 plan. Maintainer decision, 2026-12-17, approving the report-only requirement as written: "Approve as is".'
  approved_by: maintainer
  recorded_at: '2026-12-17T15:56:34.420Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 103336b57826265be7b5e055f1e4747f74e0e70afb4003b5615c77cb851eab0f
semantic_inventory:
  - claim_key: CLAIM-F8A2CE43EAA49740
    claim_text: Kibi must store the case witness observations a test records on that test's proof receipt
    role: normative
    status: modeled
    span:
      start: 0
      end: 89
  - claim_key: CLAIM-802DED9763817B35
    claim_text: Kibi coverage must report which fresh passing tests observed an edge case or a surviving claim mutant of a typed property claim
    role: normative
    status: modeled
    span:
      start: 91
      end: 218
  - claim_key: CLAIM-12E249F711AE502B
    claim_text: Kibi coverage must report a case witness observation that contradicts the claim
    role: normative
    status: modeled
    span:
      start: 220
      end: 299
  - claim_key: CLAIM-E6C19FD088CB3EAE
    claim_text: A case witness must not change a requirement's proof status
    role: normative
    status: modeled
    span:
      start: 301
      end: 360
logic_claims:
  - CLAIM-F8A2CE43EAA49740
  - CLAIM-802DED9763817B35
  - CLAIM-12E249F711AE502B
  - CLAIM-E6C19FD088CB3EAE
id: REQ-kibi-case-witness-report
type: req
---
Kibi must store the case witness observations a test records on that test's proof receipt. Kibi coverage must report which fresh passing tests observed an edge case or a surviving claim mutant of a typed property claim. Kibi coverage must report a case witness observation that contradicts the claim. A case witness must not change a requirement's proof status.

## Context

A test can record the inputs it actually ran and the outcome it saw, as kibi.case-witness.v1 observations (one JSON line each, appended by any language, or recorded with recordCaseWitness from the public proof-certificates export). kibi prove gives each integration a case-witness directory, ingests the lines after the run and stores each test's canonical observations on its receipt. A malformed line, or a line for a test outside the run, is reported as a case_witness_rejection and never fails the proof.

The cases stage matches the observations of fresh passed receipts (any verification scope) against the requirement's edge cases and surviving claim mutants: a case is observed by a test whose recorded value lies in the case's class with the outcome the claim predicts, and a surviving mutant is observed apart when a test recorded a value the claim and the mutant decide differently, with the claim's outcome. An observation whose value lies in a case's class with an outcome the claim does not predict is listed as a contradicting witness. A stale or failed receipt's observations do not count. The report is evidence for a later gate, so it changes no stage status, gap or decision.

## Source

> Layer 4 of the claim-mutation design: report-only case witnesses, 2026-12-17 plan. Maintainer decision, 2026-12-17, approving the report-only requirement as written: "Approve as is".

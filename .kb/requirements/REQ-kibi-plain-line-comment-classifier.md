---
title: A plain line comment edit is no edit of a symbol's code, and a declaration's span starts at its decorator or documentation comment
status: open
priority: must
required_evidence: tested
tags:
  - firmness
  - check
origin:
  kind: agent
  ref: 'The owner''s statement of REQ-kibi-staged-firm-edit-gate-v2 defines a plain line comment; this requirement owns the code that classifies it. Approved by the owner on 2026-12-16: Approve both.'
  approved_by: maintainer
  recorded_at: '2026-12-16T16:35:30.890Z'
rationale: The owner's rule skips only plain prose line comments and keeps decorators and documentation comments as code; the classifier and the declaration spans that carry decorators and documentation comments decide which edits the gate can skip.
semantic_text: A line comment of JS or TS code shall count as plain, so that an edit of only plain line comments is no edit of the symbol's code, only when it is `//` followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0f77ca02f9745b5cf1bc180cf99d919981db61db1a1e708f32ac6eef75a59985
semantic_inventory:
  - claim_key: CLAIM-B20D5B5859CF301F
    claim_text: A line comment of JS or TS code shall count as plain, so that an edit of only plain line comments is no edit of the symbol's code, only when it is `//` followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment
    role: normative
    status: modeled
    span:
      start: 0
      end: 313
logic_claims:
  - CLAIM-B20D5B5859CF301F
id: REQ-kibi-plain-line-comment-classifier
type: req
---
A line comment of JS or TS code shall count as plain, so that an edit of only plain line comments is no edit of the symbol's code, only when it is `//` followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment.

## Context

The owner's statement of REQ-kibi-staged-firm-edit-gate-v2 defines a plain line comment; this requirement owns the classifier that applies it and the declaration spans that carry decorators and documentation comments, so the symbols that decide it have an owner within the size limits.

## Source

> The owner's statement of REQ-kibi-staged-firm-edit-gate-v2 defines a plain line comment; this requirement owns the code that classifies it. Approved by the owner on 2026-12-16: Approve both.

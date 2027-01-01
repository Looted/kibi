---
title: A plain comment edit is no edit of a symbol's code, and a declaration's span starts at its decorator or documentation comment
status: open
priority: must
required_evidence: tested
tags:
  - firmness
  - check
origin:
  kind: agent
  ref: 'The owner''s statement of REQ-kibi-staged-firm-edit-gate-v2 defines a plain line comment; this requirement owns the code that classifies it. Approved by the owner on 2026-12-16: Approve both. Widened to every language Kibi reads and to plain one-line block comments: Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335, and chose "Yes, plain block comments too" on 2026-12-31T17:31:09Z.'
  approved_by: Piotr
  recorded_at: '2026-12-31T17:31:09Z'
rationale: The owner's rule skips only plain prose line comments and keeps decorators and documentation comments as code; the classifier and the declaration spans that carry decorators and documentation comments decide which edits the gate can skip.
semantic_text: A line comment, or a block comment that opens and closes on one line, in any language Kibi reads shall count as plain, so that an edit of only plain comments is no edit of the symbol's code, only when its comment marker is followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 30bdc7b8f181b506bcd40c03af98e6cb884004188500ed8acd933f9c846a5a63
semantic_inventory:
  - claim_key: CLAIM-A6FD2D588D789DF7
    claim_text: A line comment, or a block comment that opens and closes on one line, in any language Kibi reads shall count as plain, so that an edit of only plain comments is no edit of the symbol's code, only when its comment marker is followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment
    role: normative
    status: modeled
    span:
      start: 0
      end: 384
logic_claims:
  - CLAIM-A6FD2D588D789DF7
id: REQ-kibi-plain-line-comment-classifier
type: req
---
A line comment, or a block comment that opens and closes on one line, in any language Kibi reads shall count as plain, so that an edit of only plain comments is no edit of the symbol's code, only when its comment marker is followed by a space and prose with no directive punctuation or tool keyword, and a declaration's span shall start at its first decorator or documentation comment.

## Context

The owner's rule skips only plain prose line comments and keeps decorators and documentation comments as code; the classifier and the declaration spans that carry decorators and documentation comments decide which edits the gate can skip.

## Why this changed

The person asked that comment-only edits need no review in every language Kibi reads, and then that plain one-line block comments skip the review too.

## Source

> The owner's statement of REQ-kibi-staged-firm-edit-gate-v2 defines a plain line comment; this requirement owns the code that classifies it. Approved by the owner on 2026-12-16: Approve both. Widened to every language Kibi reads and to plain one-line block comments: Piotr said "Yes, please." on 2026-12-31T17:27:39Z to building issue 1335, and chose "Yes, plain block comments too" on 2026-12-31T17:31:09Z.

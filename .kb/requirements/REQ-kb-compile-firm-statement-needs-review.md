---
title: kb_compile_intent returns needs_review for a change to a firm requirement's statement
status: open
priority: should
required_evidence: tested
tags:
  - planning
origin:
  kind: agent
  ref: 'Statement approved as written on 2026-12-11: "Approve both as written".'
  approved_by: maintainer
  recorded_at: '2026-12-11T17:52:55.922Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 376c659ff8a138e8e1fdc3fe6c8646e555bd129a553f3ac98ab9e8258d5e34cc
semantic_inventory:
  - claim_key: CLAIM-ED0ED2852B061706
    claim_text: A kb_compile_intent update that changes the statement of a current firm requirement shall return a plan with status needs_review that names the firm requirement and asks for the person's agreement, and kb_apply_plan shall refuse that plan
    role: normative
    status: modeled
    span:
      start: 0
      end: 238
logic_claims:
  - CLAIM-ED0ED2852B061706
rationale: A kb_compile_intent update returned a ready plan with no_conflict that rewrote the statement of a firm requirement, so a rule the person set could change without their review.
id: REQ-kb-compile-firm-statement-needs-review
type: req
semantic_text: A kb_compile_intent update that changes the statement of a current firm requirement shall return a plan with status needs_review that names the firm requirement and asks for the person's agreement, and kb_apply_plan shall refuse that plan.
---
A kb_compile_intent update that changes the statement of a current firm requirement shall return a plan with status needs_review that names the firm requirement and asks for the person's agreement, and kb_apply_plan shall refuse that plan.

## Context

A kb_compile_intent update returned a ready plan with no_conflict that rewrote the statement of a firm requirement, so a rule the person set could change without their review.

---
title: Returns needs_review for a firm statement change
status: active
fact_kind: property_value
subject_key: kibi.compile.firm_statement_guard
property_key: returns_needs_review_for_firm_statement_change
operator: eq
value_type: bool
value_bool: true
canonical_key: kibi.compile.firm_statement_guard.returns_needs_review_for_firm_statement_change.eq.true
claim_key: CLAIM-ED0ED2852B061706
claim_text: A kb_compile_intent update that changes the statement of a current firm requirement shall return a plan with status needs_review that names the firm requirement and asks for the person's agreement, and kb_apply_plan shall refuse that plan
text_ref: packages/cli/src/operations/planning/compile-intent.ts
origin:
  kind: agent
  recorded_at: '2026-12-11T15:47:15.010Z'
id: FACT-compile-firm-statement-needs-review
type: fact
---

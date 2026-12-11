---
title: Firm requirements of code that imports the file in view are shown once per session
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: downstream_firm_requirements_shown_once_per_session
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-C73F53087FB4C354
claim_text: A read or pre-edit hook must also show a current firm requirement implemented by linked code that imports the file in view or being edited, within the same per-event row and character limits as the rows of the code itself, once per session whether a read row or an edit note named it first
text_ref: packages/agent-core/src/downstream-consumers.ts
origin:
  kind: agent
  recorded_at: '2026-12-11T17:53:42.613Z'
id: FACT-PROP-hook-downstream-firm-rows
type: fact
---

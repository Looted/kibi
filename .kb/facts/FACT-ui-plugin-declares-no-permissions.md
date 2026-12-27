---
title: The @getkibi/plugin-ui package must declare no permissions
status: active
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
  - provenance:req-ui-plugin-design-policy
text_ref: REQ-ui-plugin-design-policy
fact_kind: property_value
subject_key: kibi.ui_plugin.design_policy
property_key: declared_permissions
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-70EB20CAD2DF27EE
claim_text: The @getkibi/plugin-ui package must declare no permissions
origin:
  kind: agent
  ref: 'Maintainer request, 2026-10-09: UI design plugin'
  recorded_at: '2026-10-09T12:13:45.535Z'
id: FACT-ui-plugin-declares-no-permissions
type: fact
---
The kibi-plugin-ui package must declare no permissions.

Recorded as a typed semantic fact about `kibi.ui_plugin.design_policy` so REQ-ui-plugin-design-policy can be checked for contradictions.

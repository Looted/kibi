---
title: kibi-antigravity runs progressive-disclosure, firm-edit warning, and stop-reminder lifecycle hooks in Kibi workspaces
status: active
fact_kind: property_value
subject_key: kibi.antigravity.kibi_plugin
property_key: in_kibi_hook_lifecycle_enabled
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-E4843C58C6B418F2
claim_text: In an opted-in Kibi workspace, kibi-antigravity hooks must parse Antigravity protojson payloads, inject the session brief and queued progressive-disclosure file snippets on PreInvocation, warn the agent without asking the person before an edit of code that implements a firm requirement, and remind once at stop about unchecked source edits
text_ref: REQ-antigravity-hook-lifecycle-warns-firm-edits
tags:
  - strict-modeling
  - lane:strict
  - fact:property_value
origin:
  kind: agent
  recorded_at: '2026-12-18T16:34:58.811Z'
id: FACT-antigravity-hook-lifecycle-warns
type: fact
---
In a Kibi workspace the kibi-antigravity hooks parse protojson payloads, inject the session brief and queued snippets, warn the agent before an edit of firm code without asking the person, and remind once at stop.
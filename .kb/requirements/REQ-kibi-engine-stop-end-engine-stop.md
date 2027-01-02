---
title: kibi engine stop must end with ENGINE_STOP_TIMEOUT within five seconds when the engine does not answer its stop request, and must not blame another runtime directory for the SWI-Prolog process a stopped engine leaves behind
status: open
firmness: default
origin:
  kind: agent
  ref: 'Owner decision 2026-12-17: asked "Approve the 17 new requirements the bug-hunt fixes add?", answered "Approve all 17".'
  approved_by: maintainer
  recorded_at: '2026-12-17T08:10:13.651Z'
rationale: A wedged engine made the command wait without limit, and the orphaned SWI-Prolog process was reported as started in a different runtime directory.
semantic_text: kibi engine stop must end with ENGINE_STOP_TIMEOUT within five seconds when the engine does not answer its stop request, and must not blame another runtime directory for the SWI-Prolog process a stopped engine leaves behind.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3cf5b0369d5a9f81d854774739f1a0e4f276d8363ba509b192f9148a4158a759
semantic_inventory:
  - claim_key: CLAIM-F9A80CB6AFC347ED
    claim_text: kibi engine stop must end with ENGINE_STOP_TIMEOUT within five seconds when the engine does not answer its stop request, and must not blame another runtime directory for the SWI-Prolog process a stopped engine leaves behind
    role: normative
    status: modeled
    span:
      start: 0
      end: 223
    subjects:
      - kibi.engine.stop
logic_claims:
  - CLAIM-F9A80CB6AFC347ED
id: REQ-kibi-engine-stop-end-engine-stop
type: req
required_evidence: tested
---
kibi engine stop must end with ENGINE_STOP_TIMEOUT within five seconds when the engine does not answer its stop request, and must not blame another runtime directory for the SWI-Prolog process a stopped engine leaves behind.

## Context

A wedged engine made the command wait without limit, and the orphaned SWI-Prolog process was reported as started in a different runtime directory.

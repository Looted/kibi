---
title: kb_query keeps the cause of a failure and passes coded errors through
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T14:00:17.466Z'
rationale: 'A failure wrapped without its cause shows telemetry only the wrapper, so unrelated crashes share one fingerprint and cannot be told apart. Source: the same kb_query handler failures seen in usage reports.'
semantic_text: The kb_query operation must keep the error underneath as the cause of a query failure that is not a refusal, and must pass a refusal or other coded error through with its code.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 530b06744a9cca244ccd56c514eca9b4bb2ed90844e5bfffd3369a645107c9db
semantic_inventory:
  - claim_key: CLAIM-9031DA422832FFBD
    claim_text: The kb_query operation must keep the error underneath as the cause of a query failure that is not a refusal, and must pass a refusal or other coded error through with its code
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.query.input_refusal
logic_claims:
  - CLAIM-9031DA422832FFBD
id: REQ-kb-query-operation-keep-error-underneath
type: req
pair_reviews:
  - with: REQ-kb-query-operation-refuse-input-cannot
    verdict: no_conflict
    separated_by: one governs refusals of the caller's input, the other the error a failing query carries
    claims:
      - CLAIM-C37AB023E35C127F
      - CLAIM-9031DA422832FFBD
    origin:
      kind: agent
required_evidence: tested
---
The kb_query operation must keep the error underneath as the cause of a query failure that is not a refusal, and must pass a refusal or other coded error through with its code.

## Context

A failure wrapped without its cause shows telemetry only the wrapper, so unrelated crashes share one fingerprint and cannot be told apart. Source: the same kb_query handler failures seen in usage reports.

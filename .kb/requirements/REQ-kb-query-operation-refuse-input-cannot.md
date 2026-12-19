---
title: kb_query refuses an input it cannot answer with VALIDATION_FAILED
status: open
firmness: default
origin:
  kind: agent
  approved_by: maintainer
  ref: Maintainer approved the statement as written, 2026-12-18
  recorded_at: '2026-12-18T13:59:21.187Z'
rationale: 'A call that fails fast with a plain error reads as a broken tool and is counted as a failure of Kibi; a coded refusal tells the caller which field to correct. Source: kb_query handler failures seen in usage reports.'
semantic_text: The kb_query operation must refuse an input it cannot answer with the error code VALIDATION_FAILED and a message that names the field to change.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 013550c145d856124526344cdd3cfd0c166b627cc0cf389aaf2f5cb19b0ac4e1
semantic_inventory:
  - claim_key: CLAIM-C37AB023E35C127F
    claim_text: The kb_query operation must refuse an input it cannot answer with the error code VALIDATION_FAILED and a message that names the field to change
    role: normative
    status: modeled
    span:
      start: 0
      end: 143
    subjects:
      - kibi.query.input_refusal
logic_claims:
  - CLAIM-C37AB023E35C127F
id: REQ-kb-query-operation-refuse-input-cannot
type: req
pair_reviews:
  - with: REQ-kb-query-operation-keep-error-underneath
    verdict: no_conflict
    separated_by: one governs refusals of the caller's input, the other the error a failing query carries
    claims:
      - CLAIM-C37AB023E35C127F
      - CLAIM-9031DA422832FFBD
    origin:
      kind: agent
required_evidence: tested
---
The kb_query operation must refuse an input it cannot answer with the error code VALIDATION_FAILED and a message that names the field to change.

## Context

A call that fails fast with a plain error reads as a broken tool and is counted as a failure of Kibi; a coded refusal tells the caller which field to correct. Source: kb_query handler failures seen in usage reports.

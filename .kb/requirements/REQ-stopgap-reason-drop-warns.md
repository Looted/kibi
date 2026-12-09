---
title: A rewritten reason that drops a stopgap sentence is warned
status: open
priority: should
firmness: default
required_evidence: tested
tags:
  - capture
origin:
  kind: agent
  ref: 'Proposed from the Dec 8 2026 benchmark round''s finding that caveats stated in a requirement''s reason were lost when the reason was rewritten. Statement approved as written on 2026-12-09: "Approve as written", "Approve".'
  approved_by: maintainer
  recorded_at: '2026-12-09T07:37:15.522Z'
rationale: A decision often leans on a caveat that only its reason records. When an update rewrites that reason without recording the caveat in rests_on, it leaves with the old wording and nothing shows that it ever held. This follows from the benchmark round's finding that such caveats were never recorded in rests_on.
semantic_text: When an update to a requirement with no rests_on rewrites its reason so that a stopgap sentence of the old reason is gone, kb_upsert must warn, quoting the dropped sentence, that it belongs in rests_on.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 67ef797cd4c1d27e6c29330e3cb08edf92d94bac1a196a8d40226e85201daf99
semantic_inventory:
  - claim_key: CLAIM-BEDFC55EB1EE5A2A
    claim_text: When an update to a requirement with no rests_on rewrites its reason so that a stopgap sentence of the old reason is gone, kb_upsert must warn, quoting the dropped sentence, that it belongs in rests_on
    role: condition
    status: modeled
    span:
      start: 0
      end: 201
    subjects:
      - kibi.requirement.rests_on
      - kibi.upsert.requirement_reason_notes
logic_claims:
  - CLAIM-BEDFC55EB1EE5A2A
id: REQ-stopgap-reason-drop-warns
type: req
---
When an update to a requirement with no rests_on rewrites its reason so that a stopgap sentence of the old reason is gone, kb_upsert must warn, quoting the dropped sentence, that it belongs in rests_on.

## Context

Until it is copied into rests_on, a sentence in the reason is the only record of what a decision rests on. A rewrite of the reason that omits it loses it without a trace. The warning quotes the dropped sentence so the person can say whether it still holds. This follows from the benchmark round's finding that such caveats were never recorded in rests_on.

## Source

> Proposed from the Dec 8 2026 benchmark round's finding that caveats stated in a requirement's reason were lost when the reason was rewritten. Statement approved as written on 2026-12-09: "Approve as written", "Approve".

---
title: A requirement that leaves something out of its rule gets a required ask for the person's reason
status: open
priority: must
tags:
  - capture
  - supersession
origin:
  kind: human
  ref: 'Statement approved as written on 2026-12-13: "Approve as written". Statement: "When a requirement written with kb_record or kb_upsert states that something is left out of its rule (left untouched, except, apart from) and its rests_on holds nothing the person said about that, the result must ask, as a required next action, for the person''s reason for leaving it out, quoted in their words, to be recorded in rests_on."'
  recorded_at: '2026-12-13T09:18:15.017Z'
  approved_by: maintainer
semantic_text: When a requirement written with kb_record or kb_upsert states that something is left out of its rule (left untouched, except, apart from) and its rests_on holds nothing the person said about that, the result must ask, as a required next action, for the person's reason for leaving it out, quoted in their words, to be recorded in rests_on.
rationale: A person who says what to leave alone usually gives the reason in the same breath (how many, whose, who clears them), and agents kept the exception in the statement but dropped the reason, so the footing that stops being true later was never recorded. The existing hint reads only the reason and the quote, and an agent-supplied rests_on silenced it. A required next action asks for the person's words, and only an entry the person said about the exception clears it.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 0b9e777692797ab03ec309dde4c9b0c930a380a24a216abf6107c3ec47fb835d
semantic_inventory:
  - claim_key: CLAIM-AD2C66A052DCC42E
    claim_text: When a requirement written with kb_record or kb_upsert states that something is left out of its rule (left untouched, except, apart from)
    role: condition
    status: modeled
    span:
      start: 0
      end: 137
    subjects:
      - kibi.requirement.rests_on
  - claim_key: CLAIM-EFD24581FDFC9465
    claim_text: its rests_on holds nothing the person said about that, the result must ask, as a required next action, for the person's reason for leaving it out, quoted in their words, to be recorded in rests_on
    role: normative
    status: modeled
    span:
      start: 142
      end: 338
    subjects:
      - kibi.requirement.rests_on
logic_claims:
  - CLAIM-AD2C66A052DCC42E
  - CLAIM-EFD24581FDFC9465
id: REQ-rests-on-exception-reason-asked
type: req
firmness: firm
---
When a requirement written with kb_record or kb_upsert states that something is left out of its rule (left untouched, except, apart from) and its rests_on holds nothing the person said about that, the result must ask, as a required next action, for the person's reason for leaving it out, quoted in their words, to be recorded in rests_on.

## Context

A person who says what to leave alone usually gives the reason in the same breath (how many, whose, who clears them), and agents kept the exception in the statement but dropped the reason, so the footing that stops being true later was never recorded. The existing hint reads only the reason and the quote, and an agent-supplied rests_on silenced it. A required next action asks for the person's words, and only an entry the person said about the exception clears it.

## Source

> Statement approved as written on 2026-12-13: "Approve as written". Statement: "When a requirement written with kb_record or kb_upsert states that something is left out of its rule (left untouched, except, apart from) and its rests_on holds nothing the person said about that, the result must ask, as a required next action, for the person's reason for leaving it out, quoted in their words, to be recorded in rests_on."

---
title: Read and search rows stay within per-event and per-session budgets, each requirement once
status: open
priority: must
firmness: default
required_evidence: tested
tags:
  - hooks
  - read-rows
origin:
  kind: agent
  ref: 'Maintainer approval of the read and search hook statements built on the Nov 25 cost analysis, statement 4 of 6: ''Approve all as worded''. Restated so a requirement of the code in view is shown when the session''s characters are spent. Statement approved as written on 2026-12-09: "Approve all as written".'
  recorded_at: '2026-11-25T14:29:06.242Z'
  approved_by: maintainer
semantic_text: A read or search hook must show at most 3 rows per event, or 5 for a whole file, and at most 10 rows per session, and must keep its busy-file line and hint within 2,300 characters per session. A read or search hook must show each requirement at most once per session, counting rows that a Kibi tool result already showed, except that it shows a firm requirement of the focused symbol once. A read or search hook must show a requirement that a symbol in view implements, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 044e1a564911c91a2f49323202ffbb4d905b54e3fcf9dfc98d1e2e9b89baa6ff
semantic_inventory:
  - claim_key: CLAIM-CFADBAE27E378761
    claim_text: A read or search hook must show at most 3 rows per event, or 5 for a whole file, and at most 10 rows per session, and must keep its busy-file line and hint within 2,300 characters per session
    role: normative
    status: modeled
    span:
      start: 0
      end: 191
    subjects:
      - kibi.host.read_rows
  - claim_key: CLAIM-E1F55BBCFBB61C24
    claim_text: A read or search hook must show each requirement at most once per session, counting rows that a Kibi tool result already showed, except that it shows a firm requirement of the focused symbol once
    role: exception
    status: modeled
    span:
      start: 193
      end: 388
    subjects:
      - kibi.host.read_rows
  - claim_key: CLAIM-6A81A27914DDBD92
    claim_text: A read or search hook must show a requirement that a symbol in view implements, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without
    role: normative
    status: modeled
    span:
      start: 390
      end: 627
    subjects:
      - kibi.host.read_rows
logic_claims:
  - CLAIM-CFADBAE27E378761
  - CLAIM-E1F55BBCFBB61C24
  - CLAIM-6A81A27914DDBD92
rationale: Repeated and oversized context drives cost without improving success; the budgets keep read hooks below the old per-session text while a firm rule still reaches the agent before it changes the code. A session's characters spent by earlier hooks must not hide the rule that governs the code now in view, so an unseen requirement of a symbol in view is shown within the event's own limits.
id: REQ-hook-read-row-budgets
type: req
semantic_clauses:
  - A read or search hook must show at most 3 rows per event, or 5 for a whole file, and at most 10 rows per session, and must keep its busy-file line and hint within 2,300 characters per session.
  - A read or search hook must show each requirement at most once per session, counting rows that a Kibi tool result already showed, except that it shows a firm requirement of the focused symbol once.
  - A read or search hook must show a requirement that a symbol in view implements, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without.
---
A read or search hook must show at most 3 rows per event, or 5 for a whole file, and at most 10 rows per session, and must keep its busy-file line and hint within 2,300 characters per session. A read or search hook must show each requirement at most once per session, counting rows that a Kibi tool result already showed, except that it shows a firm requirement of the focused symbol once. A read or search hook must show a requirement that a symbol in view implements, if the session has not shown it, within the per-event limits even when the session's 2,300 characters are spent, listing one with rests_on before one without.

## Context

Repeated and oversized context drives cost without improving success; the budgets keep read hooks below the old per-session text while a firm rule still reaches the agent before it changes the code. A session's characters spent by earlier hooks must not hide the rule that governs the code now in view, so an unseen requirement of a symbol in view is shown within the event's own limits.

## Source

> Maintainer approval of the read and search hook statements built on the Nov 25 cost analysis, statement 4 of 6: 'Approve all as worded'. Restated so a requirement of the code in view is shown when the session's characters are spent. Statement approved as written on 2026-12-09: "Approve all as written".

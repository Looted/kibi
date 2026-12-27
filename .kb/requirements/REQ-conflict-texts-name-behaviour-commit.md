---
title: Conflict texts name the commit behind the code
status: active
firmness: default
origin:
  kind: agent
  ref: Piotr chose "Merge the three new rules into one" on the card "How should PR 1261 get past the search recall check it now misses by one question?", 2026-12-27T17:41:16Z; and Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z. This sentence is the one shown to Piotr in the decisions file of 2026-12-26 under "If you pick 'Merge the three new rules into one' on the search card".
  recorded_at: '2026-12-25T12:42:53.630Z'
  approved_by: Piotr
rationale: In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.
semantic_text: Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject. When that commit is older than the record and not missing from origin's default branch, kb_search and kb_query must attach the same note to the requirement without putting it in doubt, and a kb_record or requirement kb_upsert result that relates to it must warn with that note and say that its no-conflict outcome compares records and not code.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: e6fbad8306248c9339a5cf036e990253550647ff4080886e40399649a4c8d9ad
semantic_inventory:
  - claim_key: CLAIM-7EB19CDCFC9E70AB
    claim_text: Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject
    role: normative
    status: modeled
    span:
      start: 0
      end: 175
    subjects:
      - kibi.conflict_report.code_commit
  - claim_key: CLAIM-01A6968AF8035431
    claim_text: When that commit is older than the record and not missing from origin's default branch, kb_search and kb_query must attach the same note to the requirement
    role: condition
    status: modeled
    span:
      start: 177
      end: 332
    subjects:
      - kibi.discovery.code_age_note
  - claim_key: CLAIM-5ACA7CC709493BBB
    claim_text: without putting it in doubt
    role: descriptive
    status: modeled
    span:
      start: 333
      end: 360
    subjects:
      - kibi.discovery.code_age_note
  - claim_key: CLAIM-0B263560B919AF4A
    claim_text: a kb_record or requirement kb_upsert result that relates to it must warn with that note and say that its no-conflict outcome compares records and not code
    role: normative
    status: modeled
    span:
      start: 366
      end: 520
    subjects:
      - kibi.write_result.predating_code_warning
logic_claims:
  - CLAIM-7EB19CDCFC9E70AB
  - CLAIM-01A6968AF8035431
  - CLAIM-5ACA7CC709493BBB
  - CLAIM-0B263560B919AF4A
id: REQ-conflict-texts-name-behaviour-commit
type: req
required_evidence: tested
semantic_clauses:
  - Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject
  - When that commit is older than the record and not missing from origin's default branch, kb_search and kb_query must attach the same note to the requirement
  - without putting it in doubt
  - a kb_record or requirement kb_upsert result that relates to it must warn with that note and say that its no-conflict outcome compares records and not code
---
Every text in which Kibi reports a conflict between a firm requirement and the code must name the commit that introduced the code's current behaviour and that commit's subject. When that commit is older than the record and not missing from origin's default branch, kb_search and kb_query must attach the same note to the requirement without putting it in doubt, and a kb_record or requirement kb_upsert result that relates to it must warn with that note and say that its no-conflict outcome compares records and not code.

## Context

In 34 stale-record benchmark runs the edit hook detected every conflict between a firm record and the code, but what reached the person often lacked the commit behind the code, so they could not tell a deliberate change from drift.

## Why this changed

Three rules about naming the commit behind the code were merged into this one, so that three near-identical records no longer push other requirements down in search results. The merged sentence also counts only code on origin's default branch as older than a record. It replaces REQ-search-notes-code-predating-record and REQ-record-warns-code-predating-record.

## Source

> Piotr chose "Merge the three new rules into one" on the card "How should PR 1261 get past the search recall check it now misses by one question?", 2026-12-27T17:41:16Z
> Piotr chose "Approve the six amended wordings" on the card "Count only default-branch code as older than a rule, with the six amended wordings?", 2026-12-27T17:41:18Z
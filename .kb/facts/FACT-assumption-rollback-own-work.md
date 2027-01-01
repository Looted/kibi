---
title: An assumption's rollback accepts no commit that is not the work's own
status: active
fact_kind: property_value
subject_key: kibi.assumption_rollback
property_key: foreign_commits_accepted
operator: eq
value_type: int
value_int: 0
origin:
  kind: agent
  recorded_at: '2026-12-30T07:40:33.208Z'
id: FACT-assumption-rollback-own-work
type: fact
claim_key: CLAIM-DEDCC82F83AC751A
claim_text: kb_review_firm_edit and kibi signoff --assume must refuse an assumption whose rollback names anything but commits of the work itself, so never the commit whose behaviour the record is about or an older one, and how Kibi says to roll an assumption back must name only the work's own commits or the uncommitted change to its file
---
An assumption's rollback accepts no commit that is not the work's own.
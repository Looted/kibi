---
title: Code from a root commit made after a rule is never reported older than it
status: active
fact_kind: property_value
subject_key: kibi.imported_history
property_key: later_root_commits_reported_older
operator: eq
value_type: int
value_int: 0
claim_key: CLAIM-91A69CE0F720A82C
claim_text: Kibi must not report code as older than a requirement when the commit that gave the code its current behaviour has no parent and was authored after the requirement's origin.recorded_at, unless the statement was restated since
origin:
  kind: agent
  recorded_at: '2026-12-30T07:41:44.513Z'
id: FACT-later-root-commit-not-older
type: fact
---
Code from a root commit made after a rule is never reported older than it.
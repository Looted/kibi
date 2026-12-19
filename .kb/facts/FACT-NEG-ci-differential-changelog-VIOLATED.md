---
title: A marker in a changelog section the published release already has still excuses a difference
status: active
fact_kind: property_value
subject_key: kibi.ci.differential_gate
property_key: declarations_read_from_stale_changelog_sections
operator: eq
value_type: int
value_int: 1
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-19T00:14:38.917Z'
id: FACT-NEG-ci-differential-changelog-VIOLATED
type: fact
---
A marker in a changelog section at or below the published version is read as a declaration, so an old decision excuses a new difference.

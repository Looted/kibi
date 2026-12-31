---
title: Planned implementedBy links
status: active
fact_kind: subject
subject_key: kibi.cli.symbol.planned_link
origin:
  kind: agent
  recorded_at: '2026-12-29T21:12:03.902Z'
id: FACT-SUBJ-kibi-planned-symbol-link
type: fact
---
A planned symbol link is the implements link a requirement write records for a declaration that is not written yet, through an implementedBy or code entry marked planned: true. It is held as a symbol record with status pending until a coordinate refresh makes it active. It covers what such an entry may wait for and what activates it. It is not the staged check that blocks a commit holding a pending record (subject kibi.cli.check.staged), and not an ordinary implementedBy link to a declaration that already exists.

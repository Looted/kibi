---
title: The legacy-link marking pass of kibi migrate
status: active
fact_kind: subject
subject_key: kibi.cli.migrate.legacy_link_mark
origin:
  kind: agent
  recorded_at: '2026-12-30T12:17:33.921Z'
id: FACT-SUBJ-kibi-migrate-legacy-link-mark
type: fact
---
The pass of kibi migrate that writes granularity_reason legacy-link into the symbols manifest. It covers which symbols are marked. It is not the staged granularity check that judges a link coarse, and not the action id and code the pass reports.
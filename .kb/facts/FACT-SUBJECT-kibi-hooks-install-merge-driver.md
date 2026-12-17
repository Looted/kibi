---
title: The merge driver kibi hooks install configures
status: active
fact_kind: subject
subject_key: kibi.hooks_install.merge_driver
origin:
  kind: agent
  recorded_at: '2026-12-14T15:12:31.587Z'
id: FACT-SUBJECT-kibi-hooks-install-merge-driver
type: fact
---
The `merge.kibi.driver` setting in a repository's own Git config, which a checked-in `.gitattributes` routing the Kibi manifests to `merge=kibi` needs and a fresh clone lacks, as `kibi hooks install` leaves it.
---
title: A link that two records could take is refused
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-31T17:28:26.660Z'
id: SCEN-NEG-kibi-schema-object-link-record
type: scenario
---
Given two symbol records of one schema object, each naming a migration of its entry alone, when a requirement is linked to the object, then the link is refused naming both records and nothing is written.
---
title: A schema object's hash recorded before staging is the staged review's
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T16:24:56.346Z'
id: SCEN-kibi-schema-object-hash-before-staging
type: scenario
---
Given a firm requirement linked to a schema object and a migration that changes it, not yet staged, when kb_review_firm_edit records a keeps receipt before the migration is staged and a staged review computes the hash after it is staged, then both hashes are the same. packages/cli/tests/consumer/sql-schema-object-review.test.ts exercises it.

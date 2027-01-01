---
title: The commit check accepts a schema object receipt recorded before staging
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T16:49:10.926Z'
id: SCEN-kibi-firm-edit-schema-object-before-staging
type: scenario
---
Given a changed linked policy in an unstaged migration, when a keeps review is recorded and the change is then staged, then the commit check accepts the receipt.
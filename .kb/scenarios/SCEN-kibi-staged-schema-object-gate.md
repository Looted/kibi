---
title: A later migration that replaces a linked policy is judged
status: active
origin:
  kind: agent
  recorded_at: '2027-01-01T16:23:21.469Z'
id: SCEN-kibi-staged-schema-object-gate
type: scenario
---
Given a firm requirement linked to a policy, when a staged migration changes or drops the policy, then the staged check blocks until the change is answered, and a migration that keeps the policy asks for nothing.
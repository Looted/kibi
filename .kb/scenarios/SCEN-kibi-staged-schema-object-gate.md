---
title: A later migration that replaces a linked policy is blocked
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T18:19:10.422Z'
id: SCEN-kibi-staged-schema-object-gate
type: scenario
---
Given a firm requirement linked to a policy, when a staged migration replaces or drops the policy or does not run, then the staged check blocks, and a migration that only adds to the schema asks for nothing.
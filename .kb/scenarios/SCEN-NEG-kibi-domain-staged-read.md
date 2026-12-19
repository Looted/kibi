---
title: The commit gate does not read less than the domain loads, or list the whole tree
status: active
expects: rejection
priority: must
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-12-19T17:00:13.389Z'
id: SCEN-NEG-kibi-domain-staged-read
type: scenario
---
Given a domain that loads a member from a file the commit gate did not read, Kibi refuses to let the commit pass or fail on that partial read, and given a repository whose tree is too large to list in one buffer the gate still reads the domain without failing the commit. packages/cli/tests/consumer/domain-coverage.test.ts and packages/cli/tests/traceability/staged-code-tree.test.ts check it.
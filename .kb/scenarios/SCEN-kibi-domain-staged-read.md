---
title: A commit that stages a file a domain loads is judged against the staged domain
status: active
expects: success
priority: must
tags:
  - proof
origin:
  kind: agent
  recorded_at: '2026-12-19T17:00:11.491Z'
id: SCEN-kibi-domain-staged-read
type: scenario
---
Given a requirement that names a code-read domain whose file loads its members from another file (through a compiler alias, a workspace package, a symlinked directory or a Python package elsewhere), when a commit stages a comment-only edit of that file then the commit gate passes, and when it stages a member added there the gate reports the requirement as uncovered, whatever the working tree holds. A load that cannot be resolved reads the whole staged tree. packages/cli/tests/consumer/domain-coverage.test.ts runs each layout.
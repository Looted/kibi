---
title: 'Pending changesets keep their claims: changeset claims no contradiction'
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-18T14:38:15.532Z'
id: SCEN-changeset-claims-no-contradiction
type: scenario
---
Given two pending changesets that never take opposite sides of one error code or one pair of named subjects, when the check runs, it passes; a sentence under a condition such as a length or a case is not read as an unconditional claim.

scripts/tests/changeset-claims.test.ts `contradictions` covers the same code with opposite verbs, two shared names, and the cases that are not contradictions.

---
title: A link whose title matches several tests fails the check
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T10:17:27.191Z'
id: SCEN-NEG-changeset-claims-link-matches-several
type: scenario
---
Given a link whose title is shared by more than one test in the file, when the claims check runs, it exits 1 and says the run matched several tests.
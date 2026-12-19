---
title: A link whose title matches no test fails the check
status: active
expects: rejection
origin:
  kind: agent
  recorded_at: '2026-12-19T10:17:35.198Z'
id: SCEN-NEG-changeset-claims-link-matches-none
type: scenario
---
Given a link whose title no test in the file carries, when the claims check runs, it exits 1 and says the run matched and ran no test.
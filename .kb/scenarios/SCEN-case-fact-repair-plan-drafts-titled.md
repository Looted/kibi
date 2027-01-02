---
title: The repair plan titles a case fact by its case
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:13:37.067Z'
id: SCEN-case-fact-repair-plan-drafts-titled
type: scenario
---
Given a requirement with an uncovered edge case, when kibi coverage returns its repair plan, then the drafted fact is titled with the case, the property and whether it is accepted or refused.

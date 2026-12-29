---
title: The question about contradicted code is said first
status: active
origin:
  kind: agent
  recorded_at: '2026-12-29T11:20:02.108Z'
id: SCEN-contradiction-question-reaches-person
type: scenario
expects: success
---
Given code recorded as contradicting a firm requirement with a question for the person, when the agent edits source and then stops, then the stop note states the contradiction and its question before the reminder to record, and kibi signoff lists it.
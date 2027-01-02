---
title: kb_model names a requirement from its statement
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:08:42.298Z'
id: SCEN-kb-model-give-strict-requirement-was
type: scenario
---
Given a strict claim with no requirementId, when kb_model plans the write set, then the requirement id is built from the words of the statement and its facts are titled by the claim.

---
title: A knowledge base on schema 24 reports a grounded claim on an undefined subject
status: active
origin:
  kind: agent
  recorded_at: '2026-12-26T09:07:17.174Z'
id: SCEN-kibi-grounded-subjects-schema-gate
type: scenario
---
**GIVEN** a current requirement grounded on a fact whose subject is archived
**WHEN** `kibi check` runs on a schema 24 knowledge base
**THEN** it reports `claim-subject-undefined` for that requirement.
---
title: A later link finds the object's record and moves it
status: active
origin:
  kind: agent
  recorded_at: '2026-12-31T15:18:25.163Z'
id: SCEN-kibi-schema-object-link-record
type: scenario
---
Given a schema object that a requirement is linked to, when a later migration changes it or a squash replaces its migrations and it is linked again, then the same record names the current migration, and the record of another entry's object of the same name is left alone.
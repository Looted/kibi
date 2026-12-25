---
title: A compacted dsh session sees the rule again, and a newer knowledge base gets the notice
status: active
tags:
  - dsh
origin:
  kind: agent
  ref: 'Decision by Piotr Franczyk on 2026-12-25: chose "Both now" on the question "Build native Kibi packages for Pi and DeepSeek Harness now?". It approves building the package; the wording is the agent''s.'
  recorded_at: '2026-12-25T02:18:55.696Z'
id: SCEN-dsh-session-upkeep
type: scenario
expects: success
---
Given a Kibi repository with a requirement linked to a source file, when dsh finishes a compaction and the agent reads the file again, then the requirement is shown again. Given a knowledge base whose manifest records a newer schema, the agent gets the upgrade notice and no tools, skills or other context.

---
title: A configured provider's snapshot is accepted
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2026-12-25T21:37:37.291Z'
id: SCEN-kibi-schema-objects-capability
type: scenario
---
Given a kibi.schemas entry with the postgresql dialect and a provider activated in augment mode, when the host validates the configuration and a snapshot that names each object once with a definition and a passed file, then both are accepted.
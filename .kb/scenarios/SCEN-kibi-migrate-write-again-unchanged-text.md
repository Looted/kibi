---
title: kibi migrate derives the titles again
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:12:57.495Z'
id: SCEN-kibi-migrate-write-again-unchanged-text
type: scenario
---
Given a cut requirement title and a key-shaped fact title, when kibi migrate --yes runs, then both are derived from the unchanged text.

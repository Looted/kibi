---
title: kb_record and supersede title a long statement with its whole first sentence
status: active
expects: success
origin:
  kind: agent
  recorded_at: '2027-01-01T04:08:04.335Z'
id: SCEN-title-kibi-derives-statement-kb-record
type: scenario
---
Given a statement longer than a title, when kb_record writes it and kibi supersede replaces it, then each requirement is titled with the whole first sentence, or with the title the caller passes, trimmed.

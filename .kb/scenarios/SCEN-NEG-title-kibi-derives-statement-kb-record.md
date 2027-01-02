---
title: A long statement never gets a cut title
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2027-01-01T04:08:08.741Z'
id: SCEN-NEG-title-kibi-derives-statement-kb-record
type: scenario
---
Given a statement longer than a title, when kb_record or kibi supersede writes it, then no title ends in an ellipsis or leaves off a part of the first sentence.

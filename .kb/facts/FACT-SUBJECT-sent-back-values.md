---
title: Row fields and symbol coordinates that Kibi derives, sent back to it in a write
status: active
fact_kind: subject
subject_key: kibi.sent_back_values
origin:
  kind: agent
  recorded_at: '2026-12-24T08:57:42.110Z'
id: FACT-SUBJECT-sent-back-values
type: fact
---
Sent-back values are fields Kibi itself puts on the rows it returns, the creation time, creator, source and id of a relationship row, that a caller copies into a later write. It does not cover fields a writer decides, a relationship row whose source may stand for one of its ends, nor symbol coordinates, which an upsert refuses.

---
title: The byte span kb_upsert computes for a semantic_inventory entry that names its sentence and gives no span
status: active
fact_kind: subject
subject_key: kibi.claim_span_derivation
origin:
  kind: agent
  recorded_at: '2026-12-24T08:57:25.674Z'
id: FACT-SUBJECT-claim-span-derivation
type: fact
---
A claim span is the pair of UTF-8 byte offsets a semantic_inventory entry holds for the sentence it quotes. Deriving it means kb_upsert locating the quoted claim_text in the prose the inventory describes when the writer sent no offsets. It does not cover the claim key, the source hash or the other ledger values kb_upsert computes (kibi.upsert.derived_fields), and it never classifies a claim.

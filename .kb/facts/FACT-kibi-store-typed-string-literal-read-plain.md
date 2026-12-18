---
title: A typed string literal reads back as plain text
status: active
fact_kind: property_value
subject_key: kibi.store.typed_string_literal
property_key: read_back_as_plain_text
operator: eq
value_type: bool
value_bool: true
claim_key: CLAIM-467E5A035D4EE229
claim_text: Kibi must read back a typed string literal from the store as its plain text, including a value with an unbalanced parenthesis inside its quotes, so that an update that leaves a field out never rewrites it wrapped in a literal
text_ref: REQ-kibi-read-back-typed-string-literal
origin:
  kind: agent
  recorded_at: '2026-12-17T21:15:20.675Z'
id: FACT-kibi-store-typed-string-literal-read-plain
type: fact
---

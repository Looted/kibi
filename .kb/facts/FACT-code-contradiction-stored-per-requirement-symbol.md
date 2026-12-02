---
title: Each recorded code contradiction is a versioned JSON file per requirement and symbol carrying the statement and code hashes
status: active
fact_kind: property_value
subject_key: kibi.firm_edit_review
property_key: code_contradiction_stored_per_requirement_and_symbol
operator: eq
value_type: bool
value_bool: true
claim_text: Kibi must store each recorded code contradiction as a versioned JSON file at .kb/code-contradictions/<requirement id>/<symbol>--<digest>.json that carries the statement hash and the symbol's code hash
claim_key: CLAIM-7A5EC81E50FA50D5
text_ref: packages/agent-core/src/code-contradictions.ts
tags:
  - firmness
  - strict-modeling
origin:
  kind: agent
  recorded_at: '2026-12-02T20:26:30.150Z'
id: FACT-code-contradiction-stored-per-requirement-symbol
type: fact
---

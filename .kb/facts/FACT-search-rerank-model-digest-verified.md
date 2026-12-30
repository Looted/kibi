---
title: A model file is verified before it is installed
status: active
fact_kind: property_value
subject_key: kibi.search_rerank.model
property_key: digest_verified_before_install
operator: eq
value_type: bool
value_bool: true
origin:
  kind: agent
  recorded_at: '2026-12-30T10:27:35.503Z'
id: FACT-search-rerank-model-digest-verified
type: fact
claim_key: CLAIM-81D1777002AEE3D4
claim_text: install a file only when its SHA-256 matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off
---
A model file is verified before it is installed.
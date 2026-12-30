---
title: A model or runtime file is verified before it is installed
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
claim_key: CLAIM-22F8FB5A7F89B35C
claim_text: install a file only when its pinned digest matches, and must start no download in a CI or test run or when KIBI_SEARCH_RERANK is off
---
A downloaded model or runtime file is verified against its pinned digest before it is installed.
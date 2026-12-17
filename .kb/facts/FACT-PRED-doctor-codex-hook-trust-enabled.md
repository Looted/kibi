---
title: kibi doctor checks hooks only for an enabled Kibi Codex plugin
status: active
fact_kind: predicate
predicate_name: doctor_remediation_policy
predicate_namespace: kibi.cli
predicate_args:
  - codex_hook_trust
  - kibi_codex_plugin_enabled
  - check_hook_trust
polarity: assert
canonical_key: doctor_remediation_policy(codex_hook_trust,kibi_codex_plugin_enabled,check_hook_trust)
claim_key: CLAIM-DBB38E8D00E37FFA
claim_text: When the Kibi Codex plugin is enabled in Codex's config.toml
text_ref: .kb/requirements/REQ-doctor-codex-hook-trust.md
origin:
  kind: agent
  recorded_at: '2026-12-17T18:39:39.266Z'
id: FACT-PRED-doctor-codex-hook-trust-enabled
type: fact
---
kibi doctor checks hooks only for an enabled Kibi Codex plugin. This predicate grounds the claim of REQ-doctor-codex-hook-trust quoted in claim_text.
---
title: kibi doctor warns when fewer than all Kibi hooks are trusted
status: active
fact_kind: predicate
predicate_name: doctor_remediation_policy
predicate_namespace: kibi.cli
predicate_args:
  - codex_hook_trust
  - fewer_than_five_hooks_trusted
  - warn_and_name_how_to_trust
polarity: assert
canonical_key: doctor_remediation_policy(codex_hook_trust,fewer_than_five_hooks_trusted,warn_and_name_how_to_trust)
claim_key: CLAIM-1FDB2B2FFB758483
claim_text: fewer than all five of its hooks have a recorded trust, kibi doctor must warn that Codex skips the untrusted hooks silently and name how to trust them
text_ref: .kb/requirements/REQ-doctor-codex-hook-trust.md
origin:
  kind: agent
  recorded_at: '2026-12-17T18:39:37.398Z'
id: FACT-PRED-doctor-codex-hook-trust-warns
type: fact
---
kibi doctor warns when fewer than all Kibi hooks are trusted. This predicate grounds the claim of REQ-doctor-codex-hook-trust quoted in claim_text.
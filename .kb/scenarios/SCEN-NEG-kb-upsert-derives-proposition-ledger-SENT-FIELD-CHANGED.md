---
title: A requirement write that sends a ledger field has it judged as sent instead of replaced
status: active
expects: rejection
tags:
  - negative-path
origin:
  kind: agent
  recorded_at: '2026-11-15T20:24:04.204Z'
id: SCEN-NEG-kb-upsert-derives-proposition-ledger-SENT-FIELD-CHANGED
type: scenario
---
Given a requirement write that sends semantic_source_hash (or any of semantic_inventory_version, semantic_source_field and logic_claims) with a value for other prose, when kb_upsert checks it, then the sent value is not judged: it is replaced by the value derived from the prose and the result lists it in derivedFields as replaced. Judging the sent value would refuse a write over a value Kibi computes itself, and the writer would resend it unchanged.

packages/cli/tests/operations/mutation.test.ts and packages/cli/tests/operations-mutation/mutation/derived-fields.test.ts exercise it.

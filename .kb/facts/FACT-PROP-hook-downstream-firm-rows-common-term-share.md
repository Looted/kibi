---
title: A term shared by more than half of the module's firm rules is not counted as meaningful for downstream rows
status: active
fact_kind: property_value
subject_key: kibi.host.read_rows
property_key: downstream_meaningful_term_module_rule_share
operator: lte
value_type: number
value_number: 0.5
claim_key: CLAIM-7E6881573F59E46C
claim_text: A term that more than half of the firm rules of that module and its importers share is not meaningful, unless no rule shares a rarer one
text_ref: packages/agent-core/src/downstream-consumers.ts
origin:
  kind: agent
  recorded_at: '2026-12-19T18:20:00.000Z'
id: FACT-PROP-hook-downstream-firm-rows-common-term-share
type: fact
---
Among the current firm requirements of the module in view (its directory and the files that import it directly, at least three rules), a word found in more than half of them does not count as a shared meaningful term for downstream rows, unless no rule shares a rarer one.
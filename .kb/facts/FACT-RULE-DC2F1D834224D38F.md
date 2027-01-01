---
title: 'Rule: A deleted .sql migration belongs to every entry whose files patterns, less its exclude patterns, take in its path'
status: active
fact_kind: rule
rule_ir:
  version: kibi.logic.v1
  kind: rule
  modality: oblige
  head:
    kind: atom
    name: deleted_migration_belongs_to_entry
    args:
      - kind: var
        name: V1
        type: deleted_migration
      - kind: var
        name: V2
        type: schema_entry
  body:
    kind: all
    items:
      - kind: atom
        name: entry_patterns_take_in_migration
        args:
          - kind: var
            name: V2
            type: schema_entry
          - kind: var
            name: V1
            type: deleted_migration
  variables:
    - name: V1
      type: deleted_migration
      quantifier: forall
    - name: V2
      type: schema_entry
      quantifier: forall
rule_hash: 64155923d4dab65f06ba1109e211af1daf2f0bb3f7b1a371b1c8d40f1a92e545
semantic_key: SEM-64155923D4DAB65F06BA1109
rule_schema_id: FACT-RULE-SCHEMA-LOGIC-V1
rule_name: kibi.logic.v1
canonical_key: SEM-64155923D4DAB65F06BA1109
claim_key: CLAIM-C7E3F206B7BA30F1
claim_text: A deleted .sql migration belongs to every entry whose files patterns, less its exclude patterns, take in its path
claim_span_start: 200
claim_span_end: 313
tags:
  - lane:logic
  - logic-ir-v1
origin:
  kind: agent
  recorded_at: '2026-12-31T17:28:48.857Z'
id: FACT-RULE-DC2F1D834224D38F
type: fact
---

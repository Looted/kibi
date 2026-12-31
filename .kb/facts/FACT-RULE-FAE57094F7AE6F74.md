---
title: 'Rule: A .h header with no sign of C++ or Objective-C in its code shall be read as C'
status: active
fact_kind: rule
rule_ir:
  version: kibi.logic.v1
  kind: rule
  modality: oblige
  head:
    kind: atom
    name: read_header_as_c
    args:
      - kind: const
        value: source_analysis.language_catalog
        type: analyzer
      - kind: var
        name: V1
        type: header
  body:
    kind: all
    items:
      - kind: atom
        name: cplusplus_and_objective_c_signs_absent_from_code
        args:
          - kind: const
            value: source_analysis.language_catalog
            type: analyzer
          - kind: var
            name: V1
            type: header
      - kind: atom
        name: h_header
        args:
          - kind: const
            value: source_analysis.language_catalog
            type: analyzer
          - kind: var
            name: V1
            type: header
  variables:
    - name: V1
      type: header
      quantifier: forall
rule_hash: f85697107e3d314d817159be299fce9589a3de3b3e765280f8041ae43765bcd9
semantic_key: SEM-F85697107E3D314D817159BE
rule_schema_id: FACT-RULE-SCHEMA-LOGIC-V1
rule_name: kibi.logic.v1
canonical_key: SEM-F85697107E3D314D817159BE
tags:
  - lane:logic
  - logic-ir-v1
claim_key: CLAIM-A1834BEF221C3AEA
claim_text: A .h header with no sign of C++ or Objective-C in its code shall be read as C
claim_span_start: 0
claim_span_end: 77
text_ref: docs/architecture/multilingual-language-catalog.md
origin:
  kind: agent
  recorded_at: '2026-12-30T20:13:34.611Z'
id: FACT-RULE-FAE57094F7AE6F74
type: fact
---

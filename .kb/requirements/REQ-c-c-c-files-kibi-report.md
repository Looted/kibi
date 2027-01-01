---
title: In C, C++ and C# files, Kibi must report unions, type aliases, typedef names, concepts, conversion functions, out-of-line and specialized types and functions, and C# enums, operators, conversions, indexers, delegates and events, and must keep the locator of a declaration it already reported
status: closed
firmness: default
origin:
  kind: agent
  recorded_at: '2026-12-26T06:56:14.415Z'
rationale: A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.
semantic_text: In C, C++ and C# files, Kibi must report unions, type aliases, typedef names, concepts, conversion functions, out-of-line and specialized types and functions, and C# enums, operators, conversions, indexers, delegates and events, and must keep the locator of a declaration it already reported.
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: d8791ab5c1839119dd9eddbaf25ba3cbe613b20ac2c50d3a624711c2775b1832
semantic_inventory:
  - claim_key: CLAIM-31CA578D04BE38C9
    claim_text: In C, C++ and C# files, Kibi must report unions, type aliases, typedef names, concepts, conversion functions, out-of-line and specialized types and functions, and C# enums, operators, conversions, indexers, delegates and events, and must keep the locator of a declaration it already reported
    role: normative
    status: modeled
    span:
      start: 0
      end: 291
    subjects:
      - kibi.plugin.cfamily_symbols
logic_claims:
  - CLAIM-31CA578D04BE38C9
id: REQ-c-c-c-files-kibi-report
type: req
required_evidence: tested
---
In C, C++ and C# files, Kibi must report unions, type aliases, typedef names, concepts, conversion functions, out-of-line and specialized types and functions, and C# enums, operators, conversions, indexers, delegates and events, and must keep the locator of a declaration it already reported.

## Context

A declaration that is left out of an analysis reported as complete cannot carry a requirement link, and an edit to it goes unjudged.

---
title: Resolve .pl source language predicate schema
status: active
fact_kind: predicate_schema
predicate_name: resolve_pl_source_language
predicate_arity: 2
argument_names:
  - catalog
  - source_file
argument_types:
  - language_catalog
  - source_file
argument_descriptions:
  - Language catalog that classifies the file.
  - The .pl file whose language is resolved.
examples:
  - resolve_pl_source_language(source_analysis.language_catalog,pl_file_without_unambiguous_signal)
tags:
  - lane:ontology
  - predicate-schema
origin:
  kind: agent
  recorded_at: '2026-12-30T20:24:39.553Z'
id: FACT-SCHEMA-RESOLVE-PL-SOURCE-LANGUAGE
type: fact
---
Grounds resolving a .pl file to Perl or Prolog.
---
title: Generated source files are left to their generator by language packs and the staged check
status: open
priority: should
required_evidence: tested
tags:
  - plugin
  - multilingual
  - source-analysis
semantic_text: Kibi doctor, kibi init and kb_plan_bootstrap must not count a generated file toward a language pack unless the KB references that file. Kibi check --staged must not require a requirement link for a symbol of a file that the commit's base marks generated, unless .kb/symbols.yaml names that file. Kibi must treat a path that a package.json kibi.generatedPaths pattern matches as generated and a path that a negated pattern matches as hand-written.
origin:
  kind: agent
  ref: 'Split out of REQ-kibi-tree-sitter-language-packs, whose origin reference reads: Maintainer question, 2026-10-31, on the tree-sitter plugin shipping every grammar: "Will everyone have to load support for all languages?", then the decision to split the grammars into per-language packs in the same change. Languages added 2026-12-25: "Can we add gdscript support to kibi? Also any popular languages we don''t support yet?", then, asked about the missing ones, "Yes, all we can support confidently."'
  approved_by: maintainer
  recorded_at: '2026-12-25T21:22:54.526Z'
rationale: 'A grammar repository showed the limit of counting every tracked file: tree-sitter init writes Go, Rust, C, C++ and Python bindings that the project never edits, and doctor asked for six packs although only one generated binding backed a proof. Regenerated code also tripped the commit gate, which asked for requirement links on every exported symbol a generator rewrote.'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: aa7d9ff5169b5c181a9ca0ace950f76aabf6585bdedbddb3cc50859a41564052
semantic_inventory:
  - claim_key: CLAIM-DA96821031222FE3
    claim_text: Kibi doctor, kibi init and kb_plan_bootstrap must not count a generated file toward a language pack unless the KB references that file
    role: exception
    status: modeled
    span:
      start: 0
      end: 134
  - claim_key: CLAIM-AABBD50236D0B831
    claim_text: Kibi check --staged must not require a requirement link for a symbol of a file that the commit's base marks generated, unless .kb/symbols.yaml names that file
    role: exception
    status: modeled
    span:
      start: 136
      end: 294
  - claim_key: CLAIM-7F4F0004D2AE59DA
    claim_text: Kibi must treat a path that a package.json kibi.generatedPaths pattern matches as generated and a path that a negated pattern matches as hand-written
    role: normative
    status: modeled
    span:
      start: 296
      end: 445
logic_claims:
  - CLAIM-DA96821031222FE3
  - CLAIM-AABBD50236D0B831
  - CLAIM-7F4F0004D2AE59DA
id: REQ-kibi-generated-source-files
type: req
approval_ref: 'Maintainer decision, 2026-12-25: asked "Approve moving three existing rules about generated files into their own requirement?", answered "Approve the split". It covers the three sentences of this requirement, moved word for word.'
---
Kibi doctor, kibi init and kb_plan_bootstrap must not count a generated file toward a language pack unless the KB references that file. Kibi check --staged must not require a requirement link for a symbol of a file that the commit's base marks generated, unless .kb/symbols.yaml names that file. Kibi must treat a path that a package.json kibi.generatedPaths pattern matches as generated and a path that a negated pattern matches as hand-written.

## Context

A grammar repository showed the limit of counting every tracked file: tree-sitter init writes Go, Rust, C, C++ and Python bindings that the project never edits, and doctor asked for six packs although only one generated binding backed a proof. Regenerated code also tripped the commit gate, which asked for requirement links on every exported symbol a generator rewrote.

## Source

> Split out of REQ-kibi-tree-sitter-language-packs, whose origin reference reads: Maintainer question, 2026-10-31, on the tree-sitter plugin shipping every grammar: "Will everyone have to load support for all languages?", then the decision to split the grammars into per-language packs in the same change. Languages added 2026-12-25: "Can we add gdscript support to kibi? Also any popular languages we don't support yet?", then, asked about the missing ones, "Yes, all we can support confidently."

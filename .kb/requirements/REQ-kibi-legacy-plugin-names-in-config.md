---
title: Unscoped plugin and grammar pack names in package.json keep working after the move to @getkibi
status: open
priority: should
firmness: default
tags:
  - plugins
  - npm-scope
  - config
semantic_text: Kibi must read a kibi-plugin-* or kibi-lang-* name in package.json kibi.plugins, kibi.declinedPlugins or kibi.declinedLanguagePacks as the matching @getkibi/plugin-* or @getkibi/lang-* package. A plugin that the project lists in its dependencies only under the unscoped name must load from the @getkibi package that the unscoped package depends on.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)'
  recorded_at: '2026-12-08T09:29:00.694Z'
  approved_by: maintainer
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 313168a523c329a15cf4130c01ebcecfe1a2ab2f229f482ee75fc3e4646f05c4
semantic_inventory:
  - claim_key: CLAIM-615DB97974B529CD
    claim_text: Kibi must read a kibi-plugin-* or kibi-lang-* name in package.json kibi.plugins, kibi.declinedPlugins or kibi.declinedLanguagePacks as the matching @getkibi/plugin-* or @getkibi/lang-* package
    role: normative
    status: missing
    span:
      start: 0
      end: 192
    subjects:
      - kibi.project_config.legacy_package_names
  - claim_key: CLAIM-CE376000D005539B
    claim_text: A plugin that the project lists in its dependencies only under the unscoped name must load from the @getkibi package that the unscoped package depends on
    role: normative
    status: missing
    span:
      start: 194
      end: 347
    subjects:
      - kibi.project_config.legacy_package_names
logic_claims:
  - CLAIM-615DB97974B529CD
  - CLAIM-CE376000D005539B
id: REQ-kibi-legacy-plugin-names-in-config
type: req
required_evidence: tested
---

## Context

Kibi's plugins and grammar packs moved from kibi-plugin-* and kibi-lang-* to the @getkibi scope. Projects wrote the old names into package.json (the kibi block and their dependencies) when bootstrap offered the plugins, so a decline or an activation recorded before the move must keep its meaning, and a project that still installs the unscoped forwarding package must keep loading the plugin, including under pnpm, which does not hoist the scoped package.

## Source

> Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)

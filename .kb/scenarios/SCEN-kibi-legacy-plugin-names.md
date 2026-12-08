---
title: A project that declined or installed kibi-plugin-* keeps its choice after the move
status: active
priority: should
tags:
  - plugins
  - npm-scope
  - config
origin:
  kind: agent
  recorded_at: '2026-12-08T10:02:40.501Z'
id: SCEN-kibi-legacy-plugin-names
type: scenario
---
Given a package.json whose kibi block declines kibi-plugin-search-hints and kibi-lang-go and activates kibi-plugin-treesitter, which the project installs only under that unscoped name with pnpm, when Kibi reads the project configuration and plans plugin offers, then the declined plugin and grammar pack are not offered again and the tree-sitter plugin loads from the @getkibi/plugin-treesitter package the forwarding package installs. packages/plugin-sdk/tests/validate-contract.test.ts, project-config-mutation.test.ts, packages/cli/tests/plugins/resolve-package.test.ts and operations/bootstrap-plugin-offers.test.ts exercise it.
---
title: Printed install commands name the project's package manager
status: active
priority: should
tags:
  - cli
  - install
  - package-manager
origin:
  kind: agent
  recorded_at: '2026-12-08T18:29:49.870Z'
id: SCEN-kibi-install-commands-use-project-package-manager
type: scenario
---
Given a project with a pnpm, Yarn, Bun or npm lockfile at its root or above it, when Kibi prints a command to install a plugin, a grammar pack or the SWI-Prolog bundle, to remove a legacy package or to restore the declared dependencies, then it names that package manager's command, and npm's when the project has no lockfile or packageManager field. packages/cli/tests/utils/package-manager.test.ts, packages/cli/tests/plugins/resolve-package.test.ts, packages/cli/tests/prolog/swipl-resolver-mutation.test.ts and packages/plugin-treesitter/tests/language-packs.test.js exercise it.
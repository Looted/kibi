---
title: Install commands Kibi prints use the project's package manager
status: open
priority: should
tags:
  - cli
  - install
  - package-manager
semantic_text: The install, uninstall and dependency-install commands Kibi prints in doctor, bootstrap, plugin and SWI-Prolog bundle messages must use the package manager of the project they name. The package manager of a project must be read from the nearest lockfile, or package.json packageManager field, at or above the project root, and be npm when there is none.
origin:
  kind: agent
  ref: 'Maintainer decision, 2026-12-08: "Confirm as written" (on confirming the requirement that printed install commands use the project''s package manager)'
  approved_by: maintainer
  recorded_at: '2026-12-08T19:53:53.906Z'
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: cc68cc092ac82581efee880e5edd03bf232b167d5d34ced53d41d11aa79a9256
semantic_inventory:
  - claim_key: CLAIM-9E17A96486B98B16
    claim_text: The install, uninstall and dependency-install commands Kibi prints in doctor, bootstrap, plugin and SWI-Prolog bundle messages must use the package manager of the project they name
    role: normative
    status: modeled
    span:
      start: 0
      end: 180
    subjects:
      - kibi.cli.install_commands
  - claim_key: CLAIM-45AF39DB8BE64243
    claim_text: The package manager of a project must be read from the nearest lockfile, or package.json packageManager field, at or above the project root, and be npm when there is none
    role: normative
    status: modeled
    span:
      start: 182
      end: 352
    subjects:
      - kibi.cli.install_commands
logic_claims:
  - CLAIM-9E17A96486B98B16
  - CLAIM-45AF39DB8BE64243
id: REQ-kibi-install-commands-use-project-package-manager
type: req
required_evidence: tested
---
The install, uninstall and dependency-install commands Kibi prints in doctor, bootstrap, plugin and SWI-Prolog bundle messages must use the package manager of the project they name. The package manager of a project must be read from the nearest lockfile, or package.json packageManager field, at or above the project root, and be npm when there is none.

## Context

Kibi printed npm commands for every project, so a pnpm, Yarn or Bun project that followed a message ended up with a second lockfile. A workspace member keeps its lockfile at the workspace root, so the search continues upward.

## Source

> Maintainer decision, 2026-12-08: "Confirm as written" (on confirming the requirement that printed install commands use the project's package manager)

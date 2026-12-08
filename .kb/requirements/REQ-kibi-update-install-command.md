---
title: The update notice names the command that updates this install
status: open
priority: should
firmness: default
tags:
  - cli
  - update-notice
  - npm-scope
semantic_text: The kibi CLI update notice must name the command that installs the latest @getkibi/cli release in the way the running copy was installed. An install run from the npx cache must be told to run npx @getkibi/cli@latest. A Bun global install must be told to run bun add -g. A project dependency must be told to add @getkibi/cli with the package manager whose lockfile is at the project root, when the command runs inside that project. Any other install must be told to run npm install -g.
origin:
  kind: agent
  ref: 'Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)'
  recorded_at: '2026-12-08T09:50:21.643Z'
  approved_by: maintainer
semantic_inventory_version: kibi.semantic-inventory.v1
semantic_source_field: semantic_text
semantic_source_hash: 3cb7f62c26a2703e27bbb91a85ce713cc76425d37ec34db8da12a81d49caf7ac
semantic_inventory:
  - claim_key: CLAIM-6D512357A2ECF1E5
    claim_text: The kibi CLI update notice must name the command that installs the latest @getkibi/cli release in the way the running copy was installed
    role: normative
    status: modeled
    span:
      start: 0
      end: 136
    subjects:
      - kibi.update_notice.install_command
  - claim_key: CLAIM-09D6549F2FCDCDE5
    claim_text: An install run from the npx cache must be told to run npx @getkibi/cli@latest
    role: normative
    status: modeled
    span:
      start: 138
      end: 215
    subjects:
      - kibi.update_notice.install_command
  - claim_key: CLAIM-47CC2CB7967D9373
    claim_text: A Bun global install must be told to run bun add -g
    role: normative
    status: modeled
    span:
      start: 217
      end: 268
    subjects:
      - kibi.update_notice.install_command
  - claim_key: CLAIM-17C7F6614A95F48A
    claim_text: A project dependency must be told to add @getkibi/cli with the package manager whose lockfile is at the project root, when the command runs inside that project
    role: normative
    status: modeled
    span:
      start: 270
      end: 429
    subjects:
      - kibi.update_notice.install_command
  - claim_key: CLAIM-3DC883C0FB3A239D
    claim_text: Any other install must be told to run npm install -g
    role: normative
    status: modeled
    span:
      start: 431
      end: 483
    subjects:
      - kibi.update_notice.install_command
logic_claims:
  - CLAIM-6D512357A2ECF1E5
  - CLAIM-09D6549F2FCDCDE5
  - CLAIM-47CC2CB7967D9373
  - CLAIM-17C7F6614A95F48A
  - CLAIM-3DC883C0FB3A239D
id: REQ-kibi-update-install-command
type: req
required_evidence: tested
---

## Context

The update notice used to suggest one global npm command for every install. A project that depends on Kibi, or runs it through npx or Bun, needs the command that updates the copy it actually runs. After the move to the @getkibi scope the command names @getkibi/cli, so a project that still depends on kibi-cli is moved to the new name by the same step.

## Source

> Maintainer approval, 2026-12-08: "Approve all three" (the requirements added for the @getkibi move)

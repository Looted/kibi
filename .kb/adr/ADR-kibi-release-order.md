---
title: 'Release order: freeze, bug hunt, fix, version, master'
status: accepted
firmness: default
tags:
  - release
  - versioning
  - master
origin:
  kind: agent
  ref: 'Maintainer request, 2026-12-08: "Please update our agents.md with the updated guidelines (kibi also if we have anything release related, if not, just agents.md)." Freeze-file edit approved by the maintainer on 2026-12-18.'
  approved_by: maintainer
  recorded_at: '2026-12-18T15:28:51.463Z'
id: ADR-kibi-release-order
type: adr
---
# ADR: Release order: freeze, bug hunt, fix, version, master

## Decision

- **Release order: freeze, bug hunt, fix, version, master.** A release starts by freezing develop (no PRs board the merge train except release work), then one bug-hunt round on develop, then every finding is fixed on develop, then the version-packages PR, and master moves to that version commit right after it merges. Versioning is the last step before master; nothing lands between the version PR and master.
- **Only the release PR changes versions.** Feature and fix PRs never run `bun run version-packages` and never change `packages/core/release.json`, `releases/history.json` or package versions, even for a package rename; they add changesets. The release PR is titled `chore(release): version packages for YYYY.M.N`.
- **Master only ever points at a develop commit.** Never push, merge or open a pull request straight into master, hotfixes included: a fix lands on develop (and may be released on its own with the same order), then master moves to that develop commit. Master never carries a commit develop lacks, so master stays an ancestor of develop.
- **An unpublished release keeps its number.** `version-packages` reuses the release in `release.json` when its `kibi@YYYY.M.N` tag does not exist (after `git fetch --tags`), and assigns the next number only after a release was published. A published release is never re-cut.
- **Announce the freeze in `.github/release-freeze.json`.** The merge train reads the planned freeze window from `develop` and, from 24 hours before it until it ends, boards only release work (release-fix pull requests, the release pull request and receipt refreshes), so nobody takes labels off other PRs by hand. Every pull request also needs one fresh-context review on its head and stays under the size limit before it boards.

## Rationale

A release number was cut inside a feature PR and never published, and master carried commits develop lacked, which forced a re-cut and a master reset. Versioning last, only in the release PR, and moving master only to a develop commit keeps the released number, the released content and master in step.

The merge train enforces the freeze, the review and the size limit (REQ-ci-merge-train-release-freeze, REQ-ci-merge-train-review, REQ-ci-merge-train-size-limit). The other rules have no automated check yet, so they are recorded as a decision rather than as requirements.
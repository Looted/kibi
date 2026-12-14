---
title: Sync quarantines per source
status: accepted
firmness: firm
tags:
  - sync
  - quarantine
  - branching
origin:
  kind: human
  ref: 'Maintainer decision: approved the per-source quarantine design and requirement statements 1 to 5 as proposed, with exit 0 on quarantine, no fail flag, last-good entities kept, and the staged gate blocking every commit.'
  approved_by: maintainer
  recorded_at: '2026-12-14T11:18:40.599Z'
id: ADR-kibi-sync-quarantines-per-source
type: adr
---
# ADR: Sync quarantines per source

## Context

Extraction failures of one file were already skipped per source, but a requirement that failed proposition-complete ingestion, a pending source edited outside Kibi and a pending source whose file was gone each made `kibi sync` throw. Nothing was published: a fresh clone stayed empty, new writes were never compiled and nobody could work until every file was fixed. ADR-012 makes the branch store the truth and publishing atomic, and ADR-009 prefers precise diagnostics to silent repair; this decision keeps both while limiting what one bad file can stop.

## Decision

A source that cannot compile is quarantined: it stays out of the compiled store, every other source compiles and publishes, and the sync reports each quarantined source with its error code, message and fix (`SOURCE_EXTRACTION_FAILED`, `INVENTORY_INGESTION_FAILED`, `PENDING_SOURCE_HASH_DRIFT`, `PENDING_SOURCE_MISSING`). Failures of the workspace rather than of one source (unresolved Git conflicts, branch resolution, legacy or newer branch stores, engine, lock, save and publish errors, a damaged coordinate artifact, a receipt path that escapes the workspace) still stop the whole sync.

## Choices

- Sync exits 0 when it published with quarantined sources. Sync is the last command of the post-checkout hook, so a nonzero exit would make `git checkout` look failed, and hooks already installed cannot be updated. There is no `--fail-on-quarantine` flag.
- A source that compiled before keeps its last compiled entities, marked quarantined, so a momentary failure does not cascade into deleted relationships. A fresh clone gets nothing from the file.
- What blocks is `kibi check` (rule `source-quarantined`), the staged gate and CI. The staged gate blocks every commit while any source is quarantined, even a commit that does not touch it, following the rule that existing problems are yours.
- `kb_status` is never fresh while a source is quarantined, and `kibi doctor` lists it.
- A relationship into a quarantined source is not asserted and is counted on the quarantine finding, not reported again as dangling.
- `kibi sync --validate-only` still fails on a requirement that fails ingestion, since it exists to refuse.

## Rationale

- One broken file should cost that file, not the project: the work that is fine can be compiled, queried and committed while the broken file is fixed.
- A quiet quarantine would hide the loss, so the report names the cause and the fix, and the blocking commands refuse to move on until it is repaired.
- Faults of the workspace leave no store that could be trusted, so those stay all-or-nothing.

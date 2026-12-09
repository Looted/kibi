# SkillOpt Campaigns

`campaign.ts` is a portable, review-only orchestration prototype for producing
and checking frozen Kibi skill candidates. It does not modify the source
worktree, adopt a candidate, publish a package, or use held-out evaluation.

Run it from the repository root. Every command requires an artifact directory
outside the source worktree. `--source-root` is optional and, when supplied,
must identify the current Git root.

## Choosing the harness

Every command takes `--host codex|claude-code|opencode`. The flag wins over
`KIBI_SKILLOPT_HOST`, and Codex is the default. The resolved host and its CLI
version are recorded in `campaign.json`, in the evaluation `context.host`, and
in the package receipt. See
[Choosing the agent harness](skillopt.md#choosing-the-agent-harness).

## Commands

### Revise one skill

`revise` asks the SkillOpt optimizer step on the selected host for one paragraph anchored to the
current baseline. The step may make one format repair, but the campaign does
not start additional generation calls. The model source and the real accepted
optimizer receipt are preserved in the manifest provenance.

```text
bun scripts/skillopt-eval/campaign.ts revise \
  --artifact-root <artifact-root> \
  --skill kibi-usage \
  --objective-file <objective-file> \
  --heading "## Closeout" \
  --allow-paid \
  [--feedback <public-feedback-json>]
```

Feedback is optional and must have this exact shape:

```json
{
  "schemaVersion": "1.0.0",
  "observations": [
    {
      "family": "recovery",
      "observation": "Describe a public observation.",
      "hypothesis": "Optionally describe a public hypothesis.",
      "toolSequence": ["kb_search", "kb_query"]
    }
  ]
}
```

It cannot contain task, fixture, run, episode, private, held-out, or ID
fields. Feedback is prompt context, not evaluator evidence.

### Compose insertions offline

`compose` accepts one to four JSON insertion files. Each file contains only
`headingAnchor` and `paragraph`. Every paragraph is at most 1,600 UTF-8 bytes.
All insertions are independently anchored against the same live baseline. They
are then applied in descending source-offset order and inverted to prove exact
baseline recovery.

```text
bun scripts/skillopt-eval/campaign.ts compose \
  --artifact-root <artifact-root> \
  --skill kibi-usage \
  --insertion-file <insertion-a.json> \
  [--insertion-file <insertion-b.json>]
```

### Evaluate a reviewed full-body revision

For a structural rewrite, `compose --body-file <body.md>` freezes a complete
Markdown body instead of insertions. This emits a version 1.1 manifest with
`revisionMode: "body-replacement"` and explicit host-composed provenance.
It preserves baseline, frontmatter and resource hashes; it does not claim the
optimizer generated the revision. `--body-file` and `--insertion-file` are
mutually exclusive. Evaluation, confirmation and packaging retain the same
source, evidence and model fences. Rewriting a body never implies adoption.

Bootstrap also has a supplemental `onboarding-review` family. Its fictional
library evidence exercises tracker-only and document-only training cases and
a combined-source development case, including omitted intent and a tooling
example incorrectly selected as product policy. Scoring reconciles the report
against immutable fixture evidence and rejects false proof claims. This is a
review-decision exercise, not evidence of a successful end-to-end bootstrap.
No private project material or credentials are included.

`kibi-decisions` (core families `stated-rule-capture`, `firm-rule-conflict`,
`supersede-with-reason` and `compile-intent-review`; supplemental
`unrecorded-change-closeout` and `stopgap-assumption`) and `kibi-commit-review` (core families
`staged-impact-missing`, `coordinate-refresh-only`,
`impact-review-preparation` and `staged-rule-conflict`; supplemental
`merge-commit-scope`) start from seeded stores with one firm, human-set naming
rule. The commit-review stores also carry a staged change. Their signals,
setups and offline checks are described in [SkillOpt](skillopt.md#reasoning-cases-and-evidence-lanes).

The isolated public fixture workspaces do not inherit the source repository's
`kibi.plugins` configuration: current bootstrap cells use the builtin classifier,
not JEV. Report the modeling backend alongside the agent model. The
[bootstrap acceptance protocol](../documentation/evaluations/skillopt/bootstrap-acceptance-protocol.md)
defines separate builtin/JEV cohorts and a fuller source-to-readback acceptance
matrix. The supplemental review family does not replace that matrix.

Native offline regressions exercise the actual staged MCP path before model
runs: thin eligibility, intentional partial infrastructure, and the approved
plan's precise normative scope, application and cited readback. Correct
inspection completion is independent from a blocked infrastructure closeout.
The review scorer accepts one strict report under either a `json` or
`bootstrap-review` fence; coverage, omitted intent and proof checks are identical.


### Evaluate candidates

`evaluate` accepts one to three candidate manifest files. The baseline is
loaded automatically from the current source. Both limits are explicit:
`--repeats` is 1..3 and `--max-target-episodes` is 1..256, and the latter must
cover the complete baseline-plus-candidate development matrix. The matrix is
repeats x (candidates + 1) x development tasks. Every skill (`kibi-usage`,
`kibi-freshness`, `kibi-traceability`, `kibi-bootstrap`, `kibi-decisions` and
`kibi-commit-review`) has five development tasks: four core families plus one
supplemental family.

```text
bun scripts/skillopt-eval/campaign.ts evaluate \
  --artifact-root <artifact-root> \
  --skill kibi-usage \
  --candidate-manifest <candidate-manifest> \
  [--candidate-manifest <candidate-manifest>] \
  --max-target-episodes <count> \
  --repeats <1|2|3> \
  --allow-paid \
  [--cell-timeout-ms <ms>] \
  [--split development|train] [--family <name> ...]
```

Optional cohort and limit flags (all validated before any artifact or paid
work):

- `--cell-timeout-ms <ms>` sets the wall-clock limit of every target cell: a
  whole number from 1 to 3600000, default 300000. A slow self-hosted model may
  need more; a cell that hits the limit scores as a timeout, so compare runs
  made with the same limit only. The effective value is recorded as
  `context.cellTimeoutMs` in `evaluation.json` and in `campaign.json` under
  `cohort`.
- `--split development|train` chooses the split the cells run on (default
  `development`). `train` measures families whose capture or replacement
  variants live only in the train split. Held-out is not accepted here; it
  stays reachable only through the held-out route and its guards.
- `--family <name>` (repeatable) restricts the cohort to those families of the
  chosen split; an unknown family is refused. The `--max-target-episodes`
  check counts the filtered task set.

The split and family filter are recorded as `context.split` and
`context.families` (and in `campaign.json` `cohort`). An evaluation on the
train split or restricted to families is not a development-cohort verdict:
`confirm` refuses it with `confirmation_cohort_not_development`, and `package`
records it under `evidenceCohort` with `evidenceValid` false. Evaluations
written before these options ran on the full development split with the
default limit and are read as such.

Before any paid dispatch, the campaign validates every manifest, body hash,
baseline hash, frontmatter hash, resource hash, insertion anchor, paragraph
shape, source cleanliness, fixture readiness, and target-cell cap. It then
freezes all bodies, initializes the private cross-process target budget,
creates a fresh fixture root, and runs preflight and the capability canary. The
live screen uses the configured target and optimizer profiles (Luna medium and
Sol xhigh unless overridden; see [Model configuration](skillopt.md#model-configuration)), with source head/tree and all skill-resource fences checked
again before completion. Development tasks are generated programmatically;
private manifests are consumed internally and are never printed.

Progress is durable in `campaign-state.json`. Successful cells remain in that
state when a later cell fails. A completed artifact directory is immutable to
the campaign command and cannot be reused.

### Confirm a complete evaluation

`confirm` consumes a previous complete evaluation and performs a new frozen
baseline/candidate comparison. It never calls the optimizer. The current source,
candidate bodies, baseline, model profile, and task catalog must match. The
repeat count and target cap may change; they define a new cohort rather than
changing the campaign identity. Old cells are retained, new cells have their
own explicit run/task/local-repetition pairing, and the combined aggregate must
have no mean, hard-pass, family, or security regression.

```text
bun scripts/skillopt-eval/campaign.ts confirm \
  --artifact-root <new-artifact-root> \
  --previous-evaluation <complete-evaluation.json> \
  --max-target-episodes <count> \
  --repeats <1|2|3> \
  --allow-paid \
  [--cell-timeout-ms <ms>]
```

`confirm` repeats the previous development cohort, so it takes no `--split` or
`--family`. `--cell-timeout-ms` defaults to the previous evaluation's limit; a
different value is refused with `confirmation_cell_timeout_mismatch`, so two
limits are never pooled into one verdict.

`confirm` runs on the host that produced the previous evaluation. When
`--host` (or `KIBI_SKILLOPT_HOST`) names a different host, it fails with
`evaluation_host_mismatch` before the artifact store, preflight or canary.
When the host is unrecorded, it fails with `evaluation_host_unrecorded`.

The new comparison gets a new fixture root and target budget. It does not
cherry-pick cells or reuse an old fixture cache. Before the paid canary, every
prior cell is rechecked against its persisted request, receipt, evidence index,
artifact hashes, usage, violations, isolation sentinels, body label, and cohort
lock. Tampered content hashes, pairing keys, source fences, surface hashes, or
incomplete prior evaluations are rejected.

### Package offline

`package` accepts one to four manifests, one for each candidate skill at most.
It assembles all four canonical skills through `assembleCanonicalSkills` in an
external workspace. Only supplied candidate bodies may differ; frontmatter,
resources, and all other canonical bodies are copied from the source. This is
an offline assembly and leaves production adoption explicitly unperformed.

```text
bun scripts/skillopt-eval/campaign.ts package \
  --artifact-root <artifact-root> \
  --candidate-manifest <candidate-manifest> \
  [--candidate-manifest <candidate-manifest> ...] \
  [--evaluation <complete-evaluation.json>]
```

The package receipt reports precise manifest readiness, changed skill bodies,
and whether supplied complete evaluation evidence matched. Without
`--evaluation`, `evidenceValid` is false; no adoption claim is inferred.
Evidence from a train-split or family-filtered evaluation is recorded with its
`evidenceCohort` (`split`, `families`, `cellTimeoutMs`) and is never valid.
The receipt records the run's `host`. Evidence from another host is refused
with `package_evidence_host_mismatch` before assembly.

## Artifact Contract

Candidate manifests are strict JSON envelopes with schema version `1.0.0`, a
canonical skill, baseline/body/frontmatter/resource hashes, one to four
anchored insertions, the complete frozen body and its hash, and provenance.
Host composition has `modelSource: "none"`. Model provenance is accepted only
when it contains the receipt emitted by `runCodexSkillOptStep`; the campaign
does not manufacture receipts.

The evaluation envelope retains frozen manifests, the baseline body, every
cell, source/model/context bindings, pairings, and a content hash. A failed
run retains its partial state and any target-budget counter already reserved.
When a cell's protocol score is zero, its receipt carries `protocolFailure`.
This records the first required MCP call that was not made in the required
order, as `{ kind: "missing_required_call", tool, position }`: a public tool
name and a 1-based position, never arguments, transcript text or evaluator
content. After a complete evaluation, the campaign writes
`public-feedback.json` next to `evaluation.json`. It summarizes those misses
per variant and family in the public feedback shape above, so it can be passed
to the next `revise` with `--feedback`. The file is skipped when the public
filter rejects it.

Source fences bind Git `HEAD` and the complete tracked tree metadata. Tracked
symlinks are fenced as Git entries and are not followed while computing the
source fence. Cell receipts bind the request, replicate, cohort lock, body
label, score, failures, usage, and hashed artifacts.
The offline workflow contracts (run lock, ledger entry, run state, report,
proposal and approval) use schema version `1.1.0`. They no longer carry the
assembled-bundle gate, phase or result. Live cell evidence and campaign
envelopes stay at `1.0.0`.
No command writes Kibi metadata, source files, adoption state, commits, pushes,
or held-out results.

This is prototype-only review infrastructure. It does not establish production
adoption or replace an external approval decision.

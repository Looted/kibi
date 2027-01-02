# CONTRIBUTING.md

Contributions are welcome: bug reports, ideas and pull requests. For anything larger than a small fix, [open an issue](https://github.com/Looted/kibi/issues) first so we can agree on the approach before you write the code.

## Contributor License Agreement

Before we can merge your first pull request, you need to accept the [Kibi Contributor License Agreement](CLA.md) (CLA). You sign it once, and it covers all your contributions to Kibi.

- When you open a pull request, the CLA check comments with a link to the agreement and fails until you sign.
- To sign, comment on the pull request with exactly:

  ```
  I have read the Kibi CLA Document and I hereby sign the CLA
  ```

- The check then passes, and your signature is recorded with your GitHub account. Comment `recheck` if the check does not update.

Under the CLA you assign the copyright in your contributions to the Kibi maintainer, and you keep a license to use your own contributions for any purpose. This keeps Kibi under a single owner, so it can be offered under the AGPL as well as under other licenses, including commercial ones. Read the full text before signing. If you contribute as part of your job, make sure your employer agrees, or sign on its behalf if you are authorized to (section 7 of the CLA).

Every commit in your pull request must be made from a GitHub account that has signed, so check that your git author email is linked to your GitHub account.

## Development Setup

**Prerequisites**
- SWI-Prolog >= 9.0 on `PATH` (or `KIBI_SWIPL` pointing at it). A source checkout does not carry the bundled runtime that published packages ship. The quickest route is the published platform package: `npm pack @getkibi/swipl-linux-x64-gnu` (or `-darwin-arm64`, ...), extract it, copy its `package/` contents to `packages/swipl-<platform>/` (gitignored) and put that directory's `bin/` on `PATH`. A system install works too (see `docs/install.md`)
- Bun (latest)
- Git

**Installation**
```bash
bun install
```

## Dogfooding this repository

Cursor, OpenCode, VS Code, and Codex already load this checkout's MCP wiring
from their own project configs (`.cursor/mcp.json`, `opencode.json`,
`.vscode/mcp.json`, `.codex/config.toml`). Those files start the local build
and set `KIBI_TELEMETRY_INTERNAL=1`.

Claude Code reads project MCP servers from the repository root `.mcp.json`.
Directory scanners treat that file as Kibi's public config, so it matches the
documented consumer entry:

```json
{
  "mcpServers": {
    "kibi": {
      "command": "npx",
      "args": ["--no-install", "kibi-mcp"]
    }
  }
}
```

To dogfood the checkout `kibi-mcp` in Claude Code (worktree resolver,
diagnostic mode, internal telemetry), enable the committed template once per
clone or worktree. Claude Code local scope overrides the project `.mcp.json`
for the same server name:

```bash
claude mcp add-json --scope local kibi "$(node -e 'process.stdout.write(JSON.stringify(require("./.mcp.dev.json").mcpServers.kibi))')"
```

See `packages/claude/DEV.md` for the rest of the Claude Code dogfood setup.

## Project Structure

```
packages/
  core/       # Prolog KB core (kb.pl, schema/*.pl)
  cli/        # Node.js CLI (commands, extractors, Prolog wrapper)
  mcp/        # MCP server (stdio, JSON-RPC)
  vscode/     # VS Code extension (TreeView)
tests/
  integration/  # End-to-end tests
  benchmarks/   # Performance benchmarks
```

## Maintainer docs

These are internal working documents, not user-facing product docs:

- [Brand guide](docs/brand-guide.md) — visual identity for the logo, HTML report, and badge

## Testing

**Unit Tests (TypeScript/CLI)**
```bash
bun run test                       # Project test pipeline (unit + packed local e2e)
bun run test:unit                  # All unit tests (packages/*)
bun test packages/cli/             # CLI tests only
bun test packages/mcp/             # MCP tests only
```

**Integration Tests**
```bash
bash ./scripts/run-integration-tests.sh
```

**Prolog Tests (plunit)**
```bash
swipl -g "load_test_files([]),run_tests" -t halt packages/core/tests/kb.plt
swipl -g "load_test_files([]),run_tests" -t halt packages/core/tests/schema.plt
```

## Upgrade corpus

`packages/cli/tests/fixtures/upgrade-corpus/<version>.json` holds small knowledge bases that released Kibi CLIs wrote: committed, staged, untracked, merged from another branch, as a fresh clone has them, on two branches, and, for the first releases, in the legacy `documentation/` layout. `packages/cli/tests/consumer/upgrade-corpus.test.ts` (part of `ci-subprocess-suites`) restores each one into a temporary repository and runs the current CLI over it: `kibi migrate --yes`, `kibi sync`, `kibi check`, `kibi doctor`, a second migrate, and the requirements an old CLI would write afterwards. `kibi check` may report nothing the writing CLI did not already report, except the findings listed with a reason in `expected-upgrade-findings.json`. Each case then runs `kibi hooks install`, makes a real `git commit` through the installed pre-commit hook (accepted, unless `<version>/<scenario>:commit` in the same file lists the findings that refuse it, with a reason) and checks that every `kibi doctor` check passes.

Build the file for a release after it is published, and commit it:

```bash
bun scripts/build-kb-corpus.ts 2.48.0        # installs the package as it resolved on its release day, runs the recipes
bun test packages/cli/tests/consumer/upgrade-corpus.test.ts
```

`--out <dir>` changes where the file goes and `--package <name>` the npm package (`kibi-cli` up to 2.47.1, `@getkibi/cli` after). The recipes are in `scripts/build-kb-corpus.ts`; a state a new release can write that none covers gets a recipe there, and the files are rebuilt for the versions that can still write it. Branch stores are not stored (they are derived, and a half-restored store is not a state any CLI leaves); each branch keeps its `sync-cache.json`. Keep the files under 1 MB each.

`packages/cli/tests/operations/upgrade-boundary.test.ts` and `packages/cli/tests/consumer/upgrade-properties.test.ts` search for states the corpus lacks with fast-check. Both use a fixed seed so CI stays reproducible; to look wider, set `KIBI_PROPERTY_RUNS=100 KIBI_PROPERTY_SEED=<n>`. fast-check prints the seed and the shrunk state of a failure: turn it into a fixed regression test.

## Hunt corpus and the differential against the last release

`test/hunt-corpus/scenarios/` holds one scenario per bug the pre-release hunts found that can be reproduced offline: a workspace built by the fixture builders, a few Kibi CLI, MCP or hook calls, and the output that matters (findings, refusals, exit codes, written files). `ci-differential` (part of `ci-required`) runs every scenario twice, once with the packages the last release published (the versions npm serves as `latest` for `@getkibi/cli`, `@getkibi/mcp` and `@getkibi/codex`, not what `master` names before the publish finishes, installed into a cache keyed by those versions) and once with this checkout's build, and compares the two normalized transcripts. Workspace paths, versions, times, durations, process ids and hashes are masked first (`scripts/differential/normalize.ts`).

The job fails when:

- a scenario's output differs from the last release and no pending changeset and no changelog entry newer than the published release declares it. Declare an intended difference in the body of the changeset that causes it, on a line of its own after the release entry: `<!-- differential: scenario-id, other-scenario-id -->`. `bun run version-packages` moves a changeset's text, marker included, into the changelogs, and the job reads the entries newer than the published version of each package the release lists (a package it does not list contributes none), so the marker still counts in the release pull request and until the publish finishes, and stops counting once the release is published;
- a marker names a scenario that does not differ from the release, or does not exist (a marker must not hide anything);
- this checkout does not show the behaviour a scenario asserts (`expect`), whether or not the release did. A scenario for a bug the last release still has sets `knownBugInRelease: true`; one whose fix is not in this tree yet sets `pendingFix` and fails as soon as the fix lands, so the flag is removed with it.

Run it locally after `bun run build`:

```bash
bun scripts/differential/run.ts --list                       # the scenarios and the findings they reproduce
bun scripts/differential/run.ts --only gates-delete-leading-decorator --out /tmp/transcripts
bun scripts/differential/run.ts                              # everything, about three minutes
```

`--out` writes both transcripts per scenario so a failure can be diffed. `KIBI_DIFFERENTIAL_RELEASE_JSON=<file>` pins the release (offline runs) and `KIBI_DIFFERENTIAL_CACHE=<dir>` moves the install cache.

**Adding a scenario.** Add `test/hunt-corpus/scenarios/<id>.scenario.ts` (the id is the file name and names the area: `gates-`, `write-`, `search-`, `upgrade-`, `hosts-`), list the finding numbers it reproduces, and assert the fixed behaviour with `expect`. Build workspaces with `packages/cli/tests/helpers/awkward-workspace.ts`, which defaults to the awkward end of each dimension a route quantifies over: an entity file whose name is not its id, Kibi installed in a member folder, absolute and backslash paths, deletion-only edits, no `LANG`/`LC_ALL`, a peer that never answers, files Git has not seen. The scenario runner also unsets the locale and isolates `HOME`, the runtime directory and Git configuration. Use the same builders in unit tests so the dimensions stay in the shared fixtures instead of in one test each. A scenario for a bug found after a release is added in the pull request that fixes it.

## Install matrix and release dry run

Two CI jobs, both in `ci-required`, cover what one checkout cannot: other package managers, other places to install Kibi, and a tree with nothing built.

**`ci-install-matrix`** runs the upgrade corpus (above) against the packed tarballs of the run instead of the built source. One job per package manager (npm, pnpm, Yarn 1, Bun) and layout: `root` installs `@getkibi/cli` as a dependency of the repository's root `package.json`; `member` installs it in one member folder of a workspace monorepo (`packages/app`). Each case installs into its own folder, restores the scenario next to the install, and finds `kibi` the way a person's shell and Git hooks do: no other `kibi` is on `PATH`, so the hook must find the installed one. An install that prints a peer-dependency, deprecated or engine warning fails the case. The package manager caches are restored between runs.

Run one cell locally with the tarballs of `bun run scripts/pack-packages.ts --slice ci-pack --destination /tmp/tarballs`:

```bash
cd packages/cli
KIBI_MATRIX_MANAGER=pnpm KIBI_MATRIX_LAYOUT=member KIBI_TEST_TARBALLS=/tmp/tarballs \
  bun test --timeout 240000 tests/consumer/upgrade-corpus.test.ts -t "kibi-cli@2.47.1 staged-new"
```

**`ci-release-dry-run`** (`scripts/release-dry-run.ts`) clones the pull request head in full into a temporary folder, with no `dist/` and no `node_modules`, and does what the release pull request and the publish workflow do: `bun run version-packages` (when changesets are pending), `bun run release:refresh`, and `scripts/pack-packages.ts`. It then fails when a tarball misses a file its `package.json` points at (`main`, `types`, `bin`, each `exports` target; `scripts/tarball-entrypoints.ts` also runs on its own on a folder of tarballs), when installing the tarballs with each package manager prints a peer-dependency, deprecated or engine warning, when a package's `bin` is not linked, or when the installed `kibi --version` fails. `--managers` chooses the package managers (CI uses all four).

```bash
bun scripts/release-dry-run.ts --managers npm,pnpm,yarn,bun     # from the checkout; clones HEAD
```

## Dogfooding Kibi in another repository

To try unreleased changes in a separate consumer repository, pack the workspace into local tarballs and install those instead of the npm releases. You need Bun for the build and pack steps.

1. Build every package from the Kibi checkout:
   ```bash
   bun run build
   ```
2. Pack the publishable packages into one directory (each package's `prepack` rebuilds it, so the tarballs carry fresh `dist/` output):
   ```bash
   bun run pack:all -- --destination /tmp/kibi-tarballs
   ```
   Add `--dev-version` to stamp every tarball `<version>-dev.<short sha>` (or `--dev-version=<suffix>`), with dependencies between the packed packages pinned to those versions, so a local pack never reuses a published version number and package-manager caches cannot serve an older build under the same version.
3. In the consumer repository, depend on the tarballs and override the transitive Kibi packages so they resolve to the same local builds instead of npm. With npm:
   ```json
   {
     "devDependencies": {
       "@getkibi/cli": "file:/tmp/kibi-tarballs/getkibi-cli-<version>.tgz",
       "@getkibi/mcp": "file:/tmp/kibi-tarballs/getkibi-mcp-<version>.tgz"
     },
     "overrides": {
       "@getkibi/core": "file:/tmp/kibi-tarballs/getkibi-core-<version>.tgz",
       "@getkibi/runtime": "file:/tmp/kibi-tarballs/getkibi-runtime-<version>.tgz",
       "@getkibi/plugin-sdk": "file:/tmp/kibi-tarballs/getkibi-plugin-sdk-<version>.tgz",
       "@getkibi/plugin-builtin": "file:/tmp/kibi-tarballs/getkibi-plugin-builtin-<version>.tgz",
       "@getkibi/swipl": "file:/tmp/kibi-tarballs/getkibi-swipl-<version>.tgz"
     }
   }
   ```
   Then run `npm install` and check `npx --no-install kibi --version`. Add agent-host packages (`@getkibi/opencode`, `@getkibi/codex`, ...) the same way when you need them.

The SWI-Prolog platform packages (`@getkibi/swipl-linux-x64-gnu`, `@getkibi/swipl-darwin-arm64`, ...) are not packed: their binaries are only populated at release time. The local `@getkibi/swipl` tarball pins them to exact versions, which the consumer installs from npm, so the pinned platform version must already be published.

## Benchmarks

Run performance benchmarks:
```bash
bun run tests/benchmarks/sync.bench.ts
bun run tests/benchmarks/query.bench.ts
bun run tests/benchmarks/mcp-latency.bench.ts
```

## Code Style

- Formatting and linting use Biome. The pre-commit hook checks the staged files (on a merge commit, only those that differ from every parent) and CI checks the files a pull request changes, so a file you edit has to pass `bunx biome check` as a whole.
- Run lint: `bun run check`
- Run format: `bun run format`

## Running CI Locally

To simulate CI steps:
1. Install SWI-Prolog (via apt-get or package manager). CI itself runs the pipeline-built bundle for most jobs and a system install for `ci-integration`; see `docs/swipl-build.md`
2. Install Bun
3. Run `bun install`
4. Run `bun run test`
5. Run integration tests and benchmarks as above

## Commit Message Conventions

Use the following prefixes:
- `feat(scope): description` — New feature
- `fix(scope): description` — Bug fix
- `docs(scope): description` — Documentation changes
- `test(scope): description` — Test changes
- `chore(scope): description` — Build/config changes

## Pull Request Guidelines

- [ ] All tests pass (`bun run test`)
- [ ] Code passes linting (`bun run check`)
- [ ] Integration tests pass (`bash ./scripts/run-integration-tests.sh`)
- [ ] Documentation updated if needed
- [ ] Tests added for new features
- [ ] Commit messages follow conventions
- [ ] Under 2,500 changed lines and 100 files (not counting `.kb/`, lockfiles, generated bundles and skill mirrors); split it otherwise
- [ ] A reviewer with fresh context commented `Kibi review: pass <head sha>` (method in [docs/reviewer-brief.md](docs/reviewer-brief.md)); the merge train boards a pull request only with one

### KB Modeling Note

When documenting issues or workarounds in the KB:

- Use `fact` with `fact_kind: observation` or `meta` for bug records and workaround notes (**non-blocking lane**)
- Use `flag` only for actual runtime/config gates (not for bug records)
- **Strict facts** (subject, property_value) drive contradiction checks. `domain-contradictions` applies only to strict lane. `strict-fact-shape` is a canonical blocking check. Schema 7 migration encodes legacy polarity-only property values as typed boolean facts.
- Use `flag` only for actual runtime/config gates (not for bug records)
- See [Entity Schema](docs/entity-schema.md) and [AGENTS.md](AGENTS.md) for the canonical entity-choice guidance
---

Clear, practical, and ready for contributors.

## Changeset claims

A changeset says what a release does, and a reader relies on it. Four kinds of sentence promise something checkable, and each one must be linked to a test that asserts it:

| Form | Sentences it catches | What the linked test must show |
| --- | --- | --- |
| Equivalence | "the same output as before", "identical to", "byte-identical", "unchanged", "no behaviour change" | a comparison with something older (a baseline, golden file, differential run or the last release) |
| Refusal | "refuses", "rejects", "is refused", "a refusal", "fails with `CODE`" | the refusal, and the `CODE` the sentence names when it names one |
| Universality | "on every host", "all harnesses", "each operation", "any tool", "every package" | a loop over the registry of that set, not a list typed into the test |
| Removal | "no longer needs/requires/asks for `X`" | the input sent without `X`; the test names `X` |

Write the link as an inline comment right after the sentence (or after its full stop). The comment is left out of the release notes and the changelog:

```markdown
**A missing impact policy is a refusal, not a retry.** `kb_prepare_impact_review` now fails with an error that reports `retryable: false`. <!-- test: packages/cli/tests/consumer/reason-section-and-policy.test.ts::a missing base policy is a refusal, not a retry -->
```

- The link is `path::test title`, with the title exactly as written in `test("...")` or `it("...")`. Put several comments after a sentence when several tests share the claim; each link is judged on its own, so one failing link fails the claim.
- The test file must be a `*.test.*` file, and the test must assert (`expect`). The ledger runs the linked test alone (`bun test <file> -t <title>`; a packed end-to-end file runs on Node through `scripts/run-proof-packed-e2e.mjs`, selecting the one test by name pattern) with `KIBI_ROUTE_TRACE` pointing at a temporary directory. The CLI binary, every MCP tool call and every host hook append their route to that directory, so the test passes the check only when it passes and entered at least one of them. A test of an inner function, or one that only looks like a route test (a comment, a local fake, a process that is not Kibi), enters none and is refused. A route counts only when a process other than the test runner entered it: a call to an exported function, an import of a hook or plugin object, or a trace line the test writes itself does not. A test registered as `failing`, `fails`, `todo`, `skip` or with `expectFailure` is refused, and so is one whose body throws.
- A universality claim names a domain by its noun. The test's body, title or an enclosing `for`/`describe` must mention one of that domain's registry identifiers: `HOST_CAPABILITIES` (`test/host-matrix/capabilities.ts`), `HOST_ENV_KEYS`, `HOST_MATRIX` or `hostMatrix` for hosts, `OPERATION_REGISTRY` (`packages/agent-core/src/operation-registry.generated.ts`) or `OPERATION_CATALOG` for operations and tools, `PACKAGE_CATALOG` for packages. `CLAIM_DOMAINS` in `scripts/changeset-claims.ts` lists them; add a registry there when one lands.
- When a sentence makes a claim you cannot test, reword it so it does not. If the test shows the claim is false, fix the code or the sentence; do not link a test that does not assert it.
- Two pending changesets that take opposite sides of one subject fail: the same error code with opposite verbs (refuses against accepts), or the same two backticked names with opposite verbs (needs against no longer needs). Keep one, or supersede the earlier changeset.
- A sentence that has a claim keyword ("no longer", "identical", "same as", "refuses", "on every") but fits no form is printed as a note and never fails the check. If it promises behaviour, link a test anyway.

The check runs on three paths: `scripts/check-changeset-claims.ts --staged` in the pre-commit hook (it reads the index and runs only the links of the changesets the commit touches), `bun run release:check` (the static checks, without running the tests), and CI (every link is run). Run it yourself with `bun run scripts/check-changeset-claims.ts`.

## Staged Symbol Traceability: Contributor Guidelines

To help maintain traceability between code and requirements, all new or modified code symbols (functions, classes, modules) must be linked to at least one documented requirement before commit.

### How to add requirement links to new code

When you add or change a function, class, or module, add (or update) its entry in `.kb/symbols.yaml` through Kibi (`kb_upsert`, or `kibi upsert --input -` from the CLI): the symbol's `title` and `sourceFile`, plus an `implements` relationship to each requirement it implements (`executable_for` to a `TEST-*` entity for executable test code). Stage `.kb/symbols.yaml` with the code.

Source comments are not a traceability link. A `// implements REQ-...` comment in code is ignored by every Kibi check; the symbol manifest is the only record. `kibi migrate` lists comments left from older Kibi versions as review actions so their links can be moved into the manifest.

### How the pre-commit hook works

If you ran `kibi init`, a pre-commit hook will automatically check your staged changes. The hook enforces two hard gates:

1. **Symbol traceability**: New or modified symbols must be linked to a requirement by an `implements` relationship on their `.kb/symbols.yaml` entry. If any staged symbol lacks a requirement link, the commit is blocked.

2. **Kibi impact evidence for behavior changes**: Behavior-changing source edits must include staged Kibi impact evidence — either updated KB entity markdown under `.kb/` (requirements, scenarios, tests, facts, ADRs, flags, events) or authored `.kb/symbols.yaml` entries. An edit where every declaration the commit adds or changes already has a `.kb/symbols.yaml` entry needs nothing more (unrecorded declarations the commit did not touch only print a note); symbol coordinates are derived locally by `kibi sync` and never committed. Test-only edits (`tests/`, `*.test.*`, `*.spec.*`) and docs-only edits (`.md`) are exempt.

If `kibi check --staged` reports `kibi_impact_evidence_missing` or `symbols_manifest_stale`, resolve by:
- Querying Kibi via MCP before behavior changes
- Staging relevant KB entity docs or symbol manifest changes
- Running `kibi check --staged` to verify

The hook also blocks commits when `.kb/symbols.yaml` has unstaged changes. Stage and commit the refreshed manifest with the code or documentation change that caused it.

This repository's `.pre-commit-config.yaml` adds a change-scoped mutation check, `kibi-staged-mutation` (`bun run test:mutation:staged`): it mutates only the lines you changed in modules a Stryker lane gates and blocks the commit when a mutant survives. It exits at once when nothing staged is in a lane. On a merge commit it checks only the lines that differ from every parent (conflict resolutions and edits made while merging), not what the merged branch brings in. `KIBI_STAGED_MUTATION_TIMEOUT` sets its time cap in seconds (default 900) and `KIBI_STAGED_MUTATION=0` skips it. The `ci-staged-mutation` job runs the same check over a pull request's own changes (`bun scripts/staged-mutation.ts --base origin/develop`), so a commit that skipped the hook is still checked and `ci-required` fails on a surviving mutant; see [docs/mutation-testing.md](docs/mutation-testing.md).

You can test your staged changes manually with:

```bash
npx kibi check --staged
```

For more details, see the "Staged Symbol Traceability" section in the README.

If you ran `kibi init`, a pre-commit hook will automatically check your staged changes for missing requirement links. If any new or modified symbols are not linked to a requirement, your commit will be blocked with an error message. To proceed, add the symbol to `.kb/symbols.yaml` with an `implements` relationship to its requirement and stage it with the code.

The hook also blocks commits when `.kb/symbols.yaml` has unstaged changes. Stage and commit the refreshed manifest with the code or documentation change that caused it.

You can test your staged changes manually with:

```bash
npx kibi check --staged
```

For more details, see the "Staged Symbol Traceability" section in the README.

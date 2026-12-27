# Changesets

This directory contains [Changesets](https://github.com/changesets/changesets) configuration and changeset files for versioning and releasing the Kibi packages.

## Configuration

- **Independent Versioning**: Each package is versioned independently (`linked: []`)
- **Internal Dependencies**: Core → CLI/MCP dependency propagation enabled
- **No Auto-Commit**: Commits are handled separately per project workflow

## Usage

```bash
# Add a changeset for your changes
bunx changeset

# Check release status (what would be released)
bunx changeset status

# Version packages (updates package.json versions and changelogs)
bunx changeset version

# Publish packages (requires authentication)
bunx changeset publish
```

## Declaring a difference from the last release

`ci-differential` runs the hunt corpus with the last published release and with the branch and fails when a scenario's output differs. A changeset whose change is meant to alter a scenario's output names it in its body, on a line of its own after the release entry (the entry must follow the release marker directly):

```
<!-- release: fix -->

**Entry title.** What the user notices.

Technical summary: ...

<!-- differential: gates-delete-leading-decorator, write-supersede-passes-check -->
```

Every id must be a scenario in `test/hunt-corpus/scenarios/` and every named scenario must really differ from the release; see CONTRIBUTING.md, "Hunt corpus".

## Package Dependency Chain

```
kibi-core
    ↓
kibi-cli ──→ uses kibi-core
    ↓
kibi-mcp ──→ uses kibi-cli, kibi-core and kibi-runtime

kibi-opencode ──→ uses kibi-cli
kibi-codex, kibi-cursor, kibi-claude, kibi-zcode ──→ host plugin adapters
kibi-vscode ──→ uses kibi-cli
```

When `kibi-core` is bumped, `kibi-cli` and `kibi-mcp` will automatically update their dependency ranges. `kibi-opencode` is versioned independently and receives changelog updates through Changesets like the other npm packages.

## Adding a Changeset

1. Run `bunx changeset` or `bun run changeset`
2. Select the packages you've modified
3. Choose the semver impact (patch/minor/major)
4. Write the release marker and the summary, as described below
5. Commit the generated `.changeset/*.md` file

Changeset front matter takes only `package: bump` pairs, so the release notes metadata goes in the body. The first line of the body is a marker, `<!-- release: <category>[, highlight] -->`:

| Category | Use it for |
| --- | --- |
| `new` | a feature, command, option or check rule |
| `performance` | a measured speed, size or cost improvement; its first paragraph must contain a measured number |
| `behaviour` | anything that can refuse something that used to pass, changes a default, or needs `kibi migrate` / `kibi init` again |
| `fix` | a bug fix |
| `internal` | a refactor, build, test or docs-only change that still bumps a package; these become one closing line in the notes |

Add `highlight` (`<!-- release: new, highlight -->`) to list the entry under Highlights, whatever its category.

The first paragraph after the marker is the release-notes entry: a bold title ending in a period, then one or two sentences on what the user notices and what to do. The rest is the technical summary. One changeset is one entry, so a change with several user-visible items adds several changesets.

```markdown
---
"@getkibi/mcp": patch
---

<!-- release: performance -->

**Smaller search answers.** `kb_search` summary answers are 22 to 35% smaller (benchmark, 27 runs). They keep all five ranked decision cards, and `fields: "full"` still returns everything.

Technical summary: the summary projection drops ...
```

`bun run release:check` fails on a missing or malformed marker, an unknown category or flag, a first paragraph without a bold title, and a `performance` entry without a number. `bun run release:notes` prints the draft notes the pending changesets would produce. The marker is left out of `CHANGELOG.md` by `.changeset/changelog.cjs`.

A sentence that claims an equivalence ("the same output"), a refusal ("refuses with `CODE`"), a universal ("on every host") or a removal ("no longer needs X") links its test with `<!-- test: path::test title -->` after the sentence; `release:check` fails without it and on two changesets that contradict each other. See "Changeset claims" in `CONTRIBUTING.md`. The link comments are left out of `CHANGELOG.md` and the release notes.

## Release Workflow

1. Create changeset files on `develop` with human-readable user impact first. Feature and fix PRs only add changesets; they never version packages
2. Freeze `develop` (announce it in `.github/release-freeze.json`; the merge train stops boarding feature PRs 24 hours before the freeze), run one bug-hunt round and fix every finding on `develop`
3. In the release PR only, run `bun run version-packages` on `develop` (after `git fetch --tags`) to consume changesets, bump versions, update changelogs, sync plugin manifests, and write the draft release notes to `releases/notes/YYYY.M.N.md`. Edit that file in the release PR; the `kibi@YYYY.M.N` GitHub release body is that file followed by the package table. An unpublished release keeps its `YYYY.M.N` number; the next number is assigned only after a release was published
4. Refresh lockfile, formatting, plugin integrity manifests, analyzer qualifications, builds, and symbol coordinates in order:
   ```bash
   bun install && bun install --frozen-lockfile
   bunx biome format --write packages/*/package.json
   bun run --cwd packages/plugin-treesitter build && node packages/plugin-treesitter/scripts/verify-assets.mjs --write
   bun run --cwd packages/plugin-search-hints build && node packages/plugin-search-hints/scripts/verify-assets.mjs --write
   bun run --cwd packages/plugin-sql build   # its bytes are qualified next
   node scripts/qualify-source-analyzers.mjs --write
   bun run build
   npx --no-install kibi sync --refresh-symbol-coordinates
   bun run release:check
   ```
5. Review and commit the generated release changes in the release PR, titled `chore(release): version packages for YYYY.M.N`
6. Move `master` to the `develop` commit of that release PR (never push, merge or open a PR into `master` otherwise, hotfixes included)
7. Let the `master` publish workflow build, verify, and publish packages

Do not publish manually or merge `master` back into `develop`.

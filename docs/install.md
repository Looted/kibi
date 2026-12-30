# Installation Guide

## Prerequisites

Kibi needs **Node.js 22+** for the CLI, MCP server, and engine. npm only warns
when an older Node is active, so `kibi` and `@getkibi/mcp` check at startup and
exit with an error naming the Node they found. Both start through the first
`node` on `PATH`, so Node.js 22+ must come first there for your shell, your Git
hooks, and the agent host that launches `@getkibi/mcp`. It also needs **SWI-Prolog 9.0+**, and on supported platforms that comes with Kibi: you install nothing extra.

Git is recommended, not required. In a Git repository Kibi keeps knowledge per branch and installs the commit gate; in a directory without one it works on a single knowledge store, with no commit gate or Git hooks, and says so. Running `git init` and then `kibi init` later turns those on and keeps what was recorded ([Working without Git](error-reference.md#working-without-git-no_git_repository-git_required)).

### Bundled SWI-Prolog

`@getkibi/cli` (and `@getkibi/runtime`, which `@getkibi/mcp` uses) depend on `@getkibi/swipl`, which lists one platform package per target as an optional dependency. Your package manager installs only the one that matches your machine:

| Platform | Package | Requirement |
| --- | --- | --- |
| Linux x64 | `@getkibi/swipl-linux-x64-gnu` | glibc 2.28 or newer (for example Debian 10+, Ubuntu 20.04+, RHEL 8+) |
| Linux arm64 | `@getkibi/swipl-linux-arm64-gnu` | glibc 2.28 or newer |
| macOS arm64 (Apple silicon) | `@getkibi/swipl-darwin-arm64` | macOS 12 or newer |
| macOS x64 (Intel) | `@getkibi/swipl-darwin-x64` | macOS 12 or newer |
| Windows x64 (native) | `@getkibi/swipl-win32-x64` | Windows 10 or newer |

On these platforms `npm install --save-dev @getkibi/cli @getkibi/mcp @getkibi/core` followed by `kibi init` works on a machine with no SWI-Prolog at all. The build is relocatable, ships its own libraries and licenses, and is tested with the same Prolog suites Kibi's own CI runs.

Not covered: Alpine and other musl-based Linux, and native Windows arm64. On those, run Kibi inside WSL (a glibc distribution uses the bundled build), or install SWI-Prolog yourself as described below.

### Which SWI-Prolog Kibi uses

Kibi picks a SWI-Prolog in this order and uses the first that works:

1. `KIBI_SWIPL=<absolute path>`: that executable, which must be SWI-Prolog 9.0 or newer. An invalid value is an error, never a silent fallback.
2. The bundled platform package, after Kibi verifies its manifest and the binary's SHA-256.
3. `swipl` on your `PATH`, which must be 9.0 or newer.
4. Otherwise Kibi stops with an error that names your platform, the platform package that would have covered it, and the install command for your OS.

When both a bundled build and a system `swipl` exist, the bundled build wins, so a project behaves the same on every machine that installs the same packages. To use the system install instead, set `KIBI_SWIPL=system`, which skips the bundle and uses `swipl` from `PATH`:

```bash
KIBI_SWIPL=system npm exec -- kibi doctor
KIBI_SWIPL=/opt/swipl/bin/swipl npm exec -- kibi doctor
```

`kibi doctor` shows what was chosen: the `SWI-Prolog` check reports the source (`bundled`, `KIBI_SWIPL`, or `PATH`), the executable's path and version, and loads every library Kibi needs, so a SWI-Prolog build that lacks one (for example a minimal `swi-prolog-nox` package) fails there rather than in the middle of a command. With `--format json` the same facts appear as `details.source`, `details.path`, and `details.version`.

#### If the bundled runtime is missing

The platform packages are optional dependencies, so an install can leave them out without failing. `kibi doctor` and the first command that needs Prolog then name the package to add:

```bash
npm install --save-dev @getkibi/swipl-linux-x64-gnu   # the package for your platform
```

The usual causes:

- Installing with `--omit=optional` or `--no-optional` (or `npm_config_omit=optional`, `optional=false`). Install without it.
- pnpm `supportedArchitectures` (in `pnpm-workspace.yaml` or `package.json`) that does not include your platform, for example a Docker build that fixes `os`/`cpu` to another machine. Add your platform to it, or build the image for the platform it runs on.
- Installing on one platform and running on another (copying `node_modules` from macOS into a Linux container, or the reverse). Install on the machine, or in the image, that runs Kibi.
- An Alpine/musl host or Windows arm64, which has no bundled build; see below.

### Installing SWI-Prolog yourself

Do this on platforms with no bundled build, or when you want Kibi to use a system install through `KIBI_SWIPL=system` or `KIBI_SWIPL=<path>`. Kibi needs SWI-Prolog **9.0 or newer** with its standard libraries (`semweb`, `pcre`, `crypto`, `http/json`, `chr`, and others, all in a normal full install).

#### Ubuntu (Recommended)

The official SWI-Prolog project provides a Personal Package Archive (PPA) for Ubuntu that stays current with every release.

```bash
sudo apt-get install software-properties-common
sudo apt-add-repository ppa:swi-prolog/stable
sudo apt-get update
sudo apt-get install swi-prolog
```

#### Other Linux Distributions

Official Linux distribution packages are often outdated. For other Linux distributions, including Alpine, please refer to the official SWI-Prolog documentation:

- [Unix/Linux installation guide](https://www.swi-prolog.org/build/unix.html) - Comprehensive instructions for building from source or using other methods
- [Stable downloads page](https://www.swi-prolog.org/download/stable) - Source archives and binaries
- [Flatpak](https://flathub.org/apps/org.swi_prolog.swipl) - Available for most Linux distributions

#### macOS

```bash
brew install swi-prolog
```

#### Windows

Windows x64 needs nothing extra: the `@getkibi/swipl-win32-x64` optional dependency ships the runtime. Windows arm64 has no bundled build: use the installer from the [stable downloads page](https://www.swi-prolog.org/download/stable) and let it add `swipl` to your `PATH`, or set `KIBI_SWIPL` to the full path of `swipl.exe`. Alternatively run Kibi inside WSL, which uses the bundled build and needs no SWI-Prolog install.

#### Verify a system install

```bash
swipl --version
```

You should see output like `SWI-Prolog version 10.x.x`.

## Installing kibi

### Recommended: Agent-led setup

Kibi is operated by your coding agent, so the recommended install is a prompt. Paste this into Claude Code, Cursor, Codex, DeepSeek Harness, OpenCode, Pi, or any coding agent that can run commands in your repository:

```prompt
Set up Kibi (https://github.com/Looted/kibi) in this repository, then bootstrap its knowledge base.

1. Install: confirm Node.js 22+ is available. With the package manager this repository already uses, add @getkibi/core, @getkibi/cli and @getkibi/mcp as dev dependencies. Do not skip optional dependencies; the bundled SWI-Prolog runtime is one.
2. Initialize: run every `kibi` command through the package manager's local runner (npm: `npm exec -- kibi <command>`). Run `kibi init`; if it reports a problem, run `kibi doctor` and fix what it names. If this platform has no bundled SWI-Prolog, tell me what to install and stop.
3. Connect: register the project-local `kibi-mcp` server for the agent host you are running in, following https://getkibi.dev/guide/connect-an-agent.html. Prefer project-scoped configuration, and ask me before installing a plugin or changing global settings. Until the kb_* tools are visible to you, use Kibi's CLI JSON routes instead.
4. Bootstrap: run `kibi skills load kibi-bootstrap --format markdown` and follow that skill exactly. It starts by asking me where product intent lives outside the code (issue trackers, wikis, specs) and which sources to trust; read them through the connectors you have and cite them. Show me the complete plan and its hash, and write nothing until I approve it.
5. Verify: run `kibi check` and `kibi status`, fix anything they report, and summarize what was added. Do not commit; I will review the changes.
```

The agent picks your package manager, installs the three packages project-locally, runs `kibi init`, registers the `@getkibi/mcp` server for its own host, and runs the [bootstrap workflow](#first-run-lifecycle). It writes no product knowledge until you approve the plan, and it leaves the changes uncommitted for your review. The rest of this section is the manual route, and the reference for what the agent does.

<details>
<summary>Manual installation</summary>

### Manual: Project-local install

For a reproducible, CI-friendly workflow, install kibi as project-level dev
dependencies. Use your project's package manager; npm is shown as the Node
baseline:

```bash
npm install --save-dev @getkibi/cli @getkibi/mcp @getkibi/core
```

Equivalent project-local installs:

```bash
pnpm add -D @getkibi/cli @getkibi/mcp @getkibi/core
yarn add -D @getkibi/cli @getkibi/mcp @getkibi/core
bun add -d @getkibi/cli @getkibi/mcp @getkibi/core
```

Under Yarn Plug'n'Play the Kibi packages ask to be unplugged (`preferUnplugged`), because the Prolog engine reads its rules from files on disk. Kibi prints install commands for the package manager whose lockfile it finds.

**pnpm 11 and release age.** pnpm 11 sets `minimumReleaseAge` to 1440 minutes
(one day) by default, and refuses to resolve a version that does not meet it when
you set `minimumReleaseAge` yourself. Kibi packages are released together and
depend on each other's new versions (`@getkibi/cli` needs a matching `@getkibi/core`
range, and `@getkibi/swipl` pins its platform packages exactly), so on the day of a
release the install can fail or resolve an older, mismatched Kibi set. Either
wait out the window or exempt Kibi in `pnpm-workspace.yaml` (all Kibi packages
are published under the `@getkibi` scope; patterns need pnpm 10.17 or later):

```yaml
minimumReleaseAgeExclude:
  - "@getkibi/*"
```

`@getkibi/mcp` depends on compatible `@getkibi/cli` and `@getkibi/core` versions, but
installing all three explicitly makes version pinning and lockfile review clear.

After installation, verify the tools from the local project using your package
manager's local binary runner:

```bash
npm exec -- kibi --version
npx --no-install kibi-mcp --help
```

For other package managers, use the same local-runner pattern:

| Package manager | CLI example | MCP example |
| --- | --- | --- |
| npm | `npm exec -- kibi status` | `npx --no-install kibi-mcp` |
| pnpm | `pnpm exec kibi status` | `pnpm exec kibi-mcp` |
| Yarn | `yarn exec kibi status` | `yarn exec kibi-mcp` |

Common environment check: `npm exec -- kibi doctor` (optional troubleshooting after initialization).

Validation command: `npm exec -- kibi check`.

</details>

The CLI and MCP server are peer agent-operation surfaces. MCP-capable hosts can call the public `kb_*` contracts directly; agents in trusted project-local shells can invoke the equivalent CLI JSON routes with `kibi <route> --input <file|->`. Neither path requires direct access to `.kb/**` files.

### Kibi release versions

Each Kibi package keeps its own semantic version, so `@getkibi/cli` 2.41.0, `@getkibi/mcp` 3.25.0 and `@getkibi/core` 0.30.0 can belong to the same release. Every release therefore also gets one Kibi release version in calendar form, `YYYY.M.N`: `2026.11.0` is the first release in November 2026, and `2026.11.1` is the next one. A release version names an exact package set and says nothing about compatibility on its own.

- `kibi --version` prints both versions, for example `Kibi 2026.11.0 (@getkibi/cli 2.41.0)`.
- `kibi doctor` reports the release under "Kibi release". If an installed Kibi package has a version other than the one that release lists, it warns with a "Mixed install" message that names each package. The JSON output (`kibi doctor --format json`) carries the full manifest under `runtime.release`.
- The MCP server's title names the release, for example `Kibi MCP (Kibi 2026.11.0)`.
- Each release is published as a `kibi@<release>` GitHub release that lists every package version, with the manifest attached as `release.json`. To install a specific release, install the versions it lists.

The manifest ships in `@getkibi/core` as `release.json`. It also declares the compatibility versions of that release:

| Field | Meaning |
| --- | --- |
| `kbSchema.current` | The `.kb/manifest.json` `schemaVersion` this release reads and writes. |
| `kbSchema.migratesFrom` | The oldest `schemaVersion` that `kibi migrate` upgrades in place. |
| `operationProtocol` | The `kibiProtocol` of every CLI JSON and MCP result envelope. |
| `pluginApi` | The capability plugin API (`kibi.plugin.v1`) that plugins declare as `apiVersion`. |

Compatibility questions key off these numbers, not off package versions. A KB at `schemaVersion` 13 works with every release whose `kbSchema.current` is 13, whatever its package versions are.

### Update notices

When a newer `@getkibi/cli` is published on npm, the CLI prints one line on stderr after a command, for example:

```text
Kibi update available: @getkibi/cli 2.41.0 -> 2.42.0. Update with 'npm install -D @getkibi/cli@latest'. (KIBI_UPDATE_CHECK=0 turns this off)
```

The update command matches the install: the project's package manager (from its lockfile) for a project dependency, `npx @getkibi/cli@latest` for an npx cache, and a global install otherwise. When the newer release writes a newer KB schema (`kibi.kbSchema` in its `package.json`), the line also names the schema move and asks you to run `kibi migrate` after updating. Update `@getkibi/mcp` and the other Kibi packages to the same release; `kibi doctor` warns about a mixed install.

- The CLI asks the npm registry for the latest `@getkibi/cli` at most once a day, from a detached background process, so no command waits on the network. The request sends nothing about you or the project, and the answer is cached in Kibi's per-user state directory (`getkibi-update-check.json` next to the telemetry settings; releases before 2026.12.1 used `update-check.json`). It uses `KIBI_UPDATE_REGISTRY`, then `npm_config_registry`, then `https://registry.npmjs.org`.
- The line appears at most once a day per version, and only when stderr is a terminal. Agent and hook runs, pipes, commands that print JSON (`--json`, `--format json`, `--input`), CI and test runs, local dev builds and a Kibi source checkout never show it and never check.
- `KIBI_UPDATE_CHECK=0` or `NO_UPDATE_NOTIFIER=1` turns the check off entirely.
- `kibi doctor` reports the same answer under "Kibi updates" for every agent host and for the plain CLI: a newer version is a warning with the update command, an unreachable registry is neither a warning nor a failure.

### Moving to @getkibi packages

From Kibi 2026.12.1, every Kibi npm package is published under the `@getkibi` scope: `kibi-cli` is now `@getkibi/cli`, `kibi-mcp` is `@getkibi/mcp`, `kibi-core` is `@getkibi/core`, `kibi-opencode` is `@getkibi/opencode`, `kibi-codex` is `@getkibi/codex`, `kibi-cursor` is `@getkibi/cursor`, `kibi-plugin-<name>` is `@getkibi/plugin-<name>` and `kibi-lang-<name>` is `@getkibi/lang-<name>`. Nothing else changes: the commands are still `kibi` and `kibi-mcp`, the MCP server keeps its registry id, the KB format is the same, and the Claude Code, ZCode, Vibe, Antigravity and VS Code plugins keep their marketplace names.

First update the host plugins (Claude Code, Cursor, ZCode, Vibe, Antigravity) to this release. Their 2026.12.0 versions look only for `kibi-mcp`, so a session in a project that has only `@getkibi/mcp` gets no Kibi tools (Cursor's launcher stops with an install hint). In a team, have everyone update their plugins before the `package.json` change lands, or keep `kibi-mcp` (the forwarding package) as a dev dependency beside `@getkibi/mcp` until they have. The Codex plugin and the VS Code extension start the `kibi-mcp` command and work either way.

To move a project, replace the old packages with the new ones in one install, using the project's package manager:

```bash
npm uninstall kibi-cli kibi-mcp kibi-core
npm install --save-dev @getkibi/cli @getkibi/mcp @getkibi/core
```

Do the same for any plugin or grammar pack the project installs (for example `npm uninstall kibi-plugin-treesitter kibi-lang-go` and `npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-go`), and for a global install (`npm uninstall -g kibi-cli kibi-mcp` then `npm install -g @getkibi/cli @getkibi/mcp`). Then:

- **package.json `kibi` block:** entries in `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` that still use `kibi-plugin-*` or `kibi-lang-*` names are read as the matching `@getkibi` package, so nothing breaks; rename them when convenient.
- **OpenCode:** replace `"kibi-opencode"` with `"@getkibi/opencode"` in the `plugin` array of `opencode.json` (keep a version or tag after it if you pinned one). Until you do, the plugin says on start that the entry has moved. A `.opencode/plugins/kibi.js` file that re-exports `node_modules/kibi-opencode/dist/index.js` keeps working through the forwarding package; point it at `node_modules/@getkibi/opencode/dist/index.js` when you move.
- **Host plugins and MCP launchers** (Claude Code, Codex, Cursor, ZCode, Vibe, Antigravity, VS Code) from this release find `@getkibi/mcp` and still accept a project that has only `kibi-mcp`.
- **MCP Registry:** the registry entry now starts `npx --no-install @getkibi/mcp`, so a client that follows the registry needs `@getkibi/mcp` (or an updated `kibi-mcp`, which installs it) in the project.
- **Local Cursor or Codex plugin copies:** copy from `node_modules/@getkibi/cursor` or `node_modules/@getkibi/codex`. The `kibi-cursor` and `kibi-codex` forwarding packages carry only the code entry, not the plugin files.
- **Git hooks on fresh clones:** run `kibi init` once after the move. It keeps your choices and rewrites the `prepare` step an earlier Kibi added to package.json, which looked only for `kibi-cli`, so a fresh clone still installs the hooks.
- **pnpm release-age exclusions:** change a `"kibi-*"` pattern in `minimumReleaseAgeExclude` to `"@getkibi/*"`.

If you have not moved yet, the old names keep working for now. `kibi-cli`, `kibi-mcp`, the host packages and the plugins are published as small forwarding packages that install and run the matching `@getkibi` version. Each one is versioned inside the range of the last unscoped release (`kibi-plugin-treesitter` 5.x, `kibi-plugin-ui` 0.1.x and so on), so `npm update` brings every old package onto the new code in one step. The forwarding packages carry type declarations and the same import paths as before. Running `kibi` or `kibi-mcp` through a forwarding package prints one line on stderr with the commands that replace it; set `KIBI_SILENCE_MIGRATION_NOTICE=1` to hide it. Packages that have no code to forward (`kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages) get no new version; the tree-sitter plugin still reads an installed `kibi-lang-*` pack when its grammar is the one this release pins. Every old name is marked deprecated on npm with a pointer to this section. The forwarding packages are only a bridge: move to `@getkibi`, because a later release will stop publishing them.

The update notice and `kibi doctor` print the replacement for an install that runs through a forwarding package: for example `pnpm remove kibi-cli && pnpm add -D @getkibi/cli@latest`, or `npm uninstall -g kibi-cli && npm install -g @getkibi/cli@latest` for a global install. Adding `@getkibi/cli` alone is not enough there: under pnpm and in a global npm prefix the forwarding package keeps the `kibi` command, which stays on the version it pins.

### First-run lifecycle

After installing the packages, use this short path:

1. Run `kibi init` to create repository infrastructure and Git hooks.
2. Ask your coding agent to “Bootstrap Kibi for this repository.” The agent first asks where product intent lives outside the code (issue trackers, wikis, specs) and which of those sources are authoritative, reads them through its own connectors, and passes cited intent claims to the read-only `kb_plan_bootstrap` planner. After that it asks only questions returned by a `needs_context` result, and shows the exact plan for approval.
3. After approval, the agent passes the unchanged returned plan to `kb_apply_plan`, then runs `kb_check` and `kb_status`.
4. Continue normal work with the seeded Kibi context. Use `kibi doctor` only when typed status says infrastructure is degraded.

### Fresh clones and new machines

`kibi init` runs once per repository, but `.git/hooks`, the compiled branch store and agent plugins never travel with a clone. So that a teammate's or an agent's fresh clone still uses Kibi, `kibi init` also:

- writes a Kibi section into `AGENTS.md`, an `@AGENTS.md` import into `CLAUDE.md` and an `@./AGENTS.md` import into `GEMINI.md` (Gemini CLI reads `GEMINI.md`, not `AGENTS.md`, by default), so every coding agent, with or without a Kibi plugin, is told the knowledge base exists and how to query it;
- adds `kibi hooks install --quiet` to the root `package.json` `prepare` script, so installing dependencies installs the hooks (without a root `package.json`, run `kibi hooks install` after cloning). Yarn 2 and newer never run `prepare`, so there the step goes in `postinstall`. The step and the hooks find the CLI wherever a `package.json` in the repository declares `@getkibi/cli`, also in a subfolder or workspace member, and run it through `yarn kibi` under Plug'n'Play;
- records these choices in `package.json` `kibi.setup` (or `.kb/setup.json`).

The first Kibi query, check or write in a clone compiles the branch store from the committed sources, and agent plugins tell the agent at session start when the hooks are missing. Each piece can be turned off; see [setup choices](cli-reference.md#setup-choices). An optional pull-request gate (`kibi init --ci-gate`) runs `kibi check` in CI, where no local hook can.

### Existing Git hooks and hook managers

Git runs one script per hook, so Kibi and another tool cannot both own
`.git/hooks`. `kibi init` never edits a hook it did not write (the section
between `# BEGIN kibi-managed` and `# END kibi-managed` is the only part it
touches); it reports such a hook as skipped instead. When the repository uses
a hook manager, Kibi leaves the hooks to the manager and you add Kibi's
commands to the manager's configuration.

These are the commands Kibi's own hooks run. Any setup that runs the same
commands under the same conditions is equivalent:

| Git hook | When | Commands (all must succeed) |
| --- | --- | --- |
| `pre-commit` | every commit | `kibi check-generated --staged --changed-only`, then `kibi check --staged` |
| `post-checkout` | branch checkouts only (third hook argument is `1`) | `kibi sync` |
| `post-merge` | every merge | `kibi sync` |
| `post-rewrite` | rebases only (first hook argument is `rebase`) | `kibi sync` |

The sync hooks compile the checked-out branch's KB store, so tools and the
next commit see current knowledge; the pre-commit commands are Kibi's commit
gate. Hooks never run in CI: run `kibi sync` there (with `KIBI_BRANCH` set
when the checkout is a detached HEAD) before `kibi check`.

**What `kibi init` does.** It detects lefthook (a `lefthook.yml` or its
variants, or hook runners lefthook generated), husky (`core.hooksPath` set to
`.husky` or `.husky/_`, or a `.husky/` directory) and the pre-commit framework
(`.pre-commit-config.yaml` or hooks it generated). With one present it
installs nothing into the hooks directory and prints the configuration to add
for every hook the manager does not visibly run Kibi's commands for yet. Use
`--no-hooks` to skip hook setup altogether.

**Print the configuration** in your manager's format at any time; it writes
nothing:

```bash
npx --no-install kibi init --print-hook all --format lefthook    # or husky, pre-commit
npx --no-install kibi init --print-hook pre-commit               # one hook, as a shell snippet
```

`--print-hook` takes `pre-commit`, `post-checkout`, `post-merge`,
`post-rewrite` or `all`; `--format` takes `shell` (the default), `lefthook`,
`husky` or `pre-commit`.

- **lefthook**: merge the printed entries into `lefthook.yml`, then run
  `lefthook install`:

  ```yaml
  pre-commit:
    commands:
      kibi-check:
        run: npx --no-install kibi check-generated --staged --changed-only && npx --no-install kibi check --staged
  post-checkout:
    commands:
      # {3} is 1 for a branch checkout, 0 for a file checkout.
      kibi-sync:
        run: if [ "{3}" = "1" ]; then npx --no-install kibi sync; fi
  post-merge:
    commands:
      kibi-sync:
        run: npx --no-install kibi sync
  post-rewrite:
    commands:
      kibi-sync:
        run: if [ "{1}" = "rebase" ]; then npx --no-install kibi sync; fi
  ```

- **husky** (or any hand-written shell hook): append the printed snippet to
  each hook file. It finds a project-local `kibi` even when
  `node_modules/.bin` is not on the hook's `PATH`, and stops the commit if
  either check fails:

  ```bash
  npx --no-install kibi init --print-hook pre-commit >> .husky/pre-commit
  npx --no-install kibi init --print-hook post-checkout >> .husky/post-checkout
  npx --no-install kibi init --print-hook post-merge >> .husky/post-merge
  npx --no-install kibi init --print-hook post-rewrite >> .husky/post-rewrite
  ```

- **pre-commit framework**: merge the printed local hooks into
  `.pre-commit-config.yaml` and add the hook types to
  `default_install_hook_types`, then run `pre-commit install`. The
  post-checkout and post-rewrite entries read the hook arguments from
  `PRE_COMMIT_CHECKOUT_TYPE` and `PRE_COMMIT_REWRITE_COMMAND`.

Calling the commands through a task runner (`task`, `make`, `just`, an npm
script) works too. `kibi doctor` reads the manager's configuration (lefthook
YAML or JSON, `.husky/<hook>`, `.pre-commit-config.yaml`) and passes each hook
that visibly runs Kibi's commands. It cannot follow a task runner, so a hook
that reaches Kibi that way is reported as a warning naming the commands to
check, never as a failure.

Avoid auto-install or hot-load commands for MCP startup (`npx -y`, `pnpm dlx` /
`pnx`, or `yarn dlx`) unless you intentionally
want the client to fetch a package outside the project lockfile.

### OpenCode MCP

For OpenCode, add a local MCP server in `opencode.json`. OpenCode uses a token-array `command` field. This npm example is local-only and does not download packages at startup:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "kibi": {
      "type": "local",
      "command": ["npx", "--no-install", "kibi-mcp"],
      "enabled": true
    }
  }
}
```

If your project uses another package manager, keep the same MCP shape and use
that manager's local binary runner. For example, pnpm projects can use:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "kibi": {
      "type": "local",
      "command": ["pnpm", "exec", "kibi-mcp"],
      "enabled": true
    }
  }
}
```

### VS Code MCP

For VS Code, create `.vscode/mcp.json`. VS Code uses a `command` string with a separate `args` array:

```json
{
  "servers": {
    "kibi": {
      "type": "stdio",
      "command": "npx",
      "args": ["--no-install", "kibi-mcp"]
    }
  }
}
```

If you use pnpm, replace `"command": "npx"` and `"args"` with:

```json
{
  "servers": {
    "kibi": {
      "type": "stdio",
      "command": "pnpm",
      "args": ["exec", "kibi-mcp"]
    }
  }
}
```

### Optional: OpenCode plugin

`@getkibi/opencode` is an optional OpenCode plugin. It injects Kibi guidance,
provides the `/kibi-bootstrap` convenience command when the host supports it, and runs
background sync/check maintenance. When the file being edited implements a
requirement, the guidance names it, what it must keep true, and the decision
behind it.

On OpenCode v1 and on OpenCode 2.x the plugin also runs the decision hooks the
other host plugins run (see [OpenCode v1 and v2](#opencode-v1-and-v2) for what
each version needs). A message that states a rule is noted, and the note and a fill-in
`kb_record` capture template are added to the result of the session's first
source edit. An edit of code that implements a firm requirement is stopped once
with the notice to record a change that breaks the rule as an assumption for the
person to settle before the pull request and, after the edit, to record a verdict
with `kb_review_firm_edit` (the same edit tried again goes through;
`KIBI_CONFIRM_FIRM_EDITS=0` turns the stop off, never the commit gate). When a
session that changed source and recorded nothing goes idle, the plugin asks once
for the capture, or for `kibi signoff` after requirement writes. Shell in-place
edits (`sed -i`, `>`, `tee`) count as source edits. v1 runs them from the
plugin hooks `chat.message`, `tool.execute.before` and `session.idle`; OpenCode
2.x runs them from its `tool` hooks and from the session hooks `prompt` and
`experimental.idle`, which the plugin bridges to the same behaviour. They are
off only on the 1.19 preview of the v2 API (`@opencode-ai/plugin` 1.19.6),
which has no tool or session domain.

Canonical bootstrap behavior lives in the
bundled `kibi-bootstrap` skill (`kb_plan_bootstrap`, preview, apply via the approved plan).
Generic MCP agents should start from
[generic-agent onboarding](generic-agent-onboarding.md). The plugin does **not**
ship a replacement `kibi` or `@getkibi/mcp` binary, so keep the base `@getkibi/cli`,
`@getkibi/mcp`, and `@getkibi/core` packages installed and keep the `mcp.kibi` server
configured separately.

```bash
npm install --save-dev @getkibi/opencode
```

```json
{
  "plugin": ["@getkibi/opencode"]
}
```

The OpenCode plugin auto-updates itself by default on OpenCode startup. This
only refreshes OpenCode's cached `@getkibi/opencode` package; it does not update
your project-local `@getkibi/cli`, `@getkibi/mcp`, or `@getkibi/core` dependencies. To lock
the plugin, use an exact semver entry in the plugin array:

```json
{
  "plugin": ["@getkibi/opencode@<version>"]
}
```

Set `autoUpdate: false` in `.opencode/kibi.json` or
`~/.config/opencode/kibi.json` to disable the startup updater entirely.

A pinned or stale plugin can drift from the CLI beside it, so `kibi doctor` reads
the plugin array of the OpenCode config files and OpenCode's plugin cache, the
Codex plugin directory (`~/.codex/plugins`, or `$CODEX_HOME/plugins`), the
Cursor plugin directory (`~/.cursor/plugins`) and Pi's package directories
(`~/.pi/agent/npm`, or `$PI_CODING_AGENT_DIR/npm`, and the project's `.pi/npm`). It warns ("Host plugins") when a
plugin's version differs from the one the installed Kibi release lists for
`@getkibi/opencode`, `@getkibi/codex`, `@getkibi/cursor`, `@getkibi/pi` or `@getkibi/dsh`, with the entry to
change or the step to run. The release lists no version for the Claude Code,
ZCode, Antigravity, Vibe and OpenClaw plugins, so the check names them as not
version-checked rather than reporting them as matching.

On OpenCode 1.x a `plugin` array entry always installs from npm into OpenCode's
cache, never from the project's `node_modules`, and a `file://` path there does
not load. To run the version installed in the project instead, drop the array
entry and re-export it from `.opencode/plugins/kibi.js`:

```js
export { default } from "../../node_modules/@getkibi/opencode/dist/index.js";
```

The local file is not auto-updated; it follows the project's installed
version. On OpenCode 2.x the same re-export file works in the project
directory, but a session started in a git worktree (`opencode run -w`, a worktree
created by OpenCode) runs in a directory that has no `node_modules`, so the
relative re-export loads nothing and says nothing. For 2.x, list the installed
package by absolute path in the `plugins` array instead, which also works in a
worktree:

```json
{ "plugins": ["/absolute/path/to/project/node_modules/@getkibi/opencode"] }
```

See `packages/opencode/README.md`.

The plugin's internal maintenance expects a `kibi` CLI command to be available
from the project context or `PATH`; the canonical setup above satisfies that by
installing `@getkibi/cli` project-locally.

#### OpenCode v1 and v2

The same `@getkibi/opencode` package loads on OpenCode v1 (1.4 and later) and on
OpenCode v2. The default export carries both plugin shapes: v1 reads
`{ id, server }` (and `{ id, tui }` for the TUI entry), and v2 reads
`{ id, setup }`. Install it the same way on either version; only the config
key differs:

| OpenCode | Config key for the plugin | Entry forms |
| --- | --- | --- |
| 1.x | `plugin` | npm package name (installed into OpenCode's cache), `file://` path |
| 2.x | `plugins` (`plugin` is deprecated) | package name, or an absolute directory path |

On 2.x a `.opencode/plugins/` file and the `plugins` array both load the plugin;
use the array with an absolute directory path when the session may run in a git
worktree (see below).

A directory install (a distro package or a local folder) does not read
`package.json` `"exports"`. The package ships root `index.js` and `tui.js`
shims that re-export the built server and TUI entries, so both parts load.
Without `tui.js`, that install reports the server plugin only.

On OpenCode v2:

- Kibi guidance, background sync/check maintenance, `/kibi-bootstrap`, the
  seven bundled skills (each added once to OpenCode's skill list) and the
  decision hooks work as on v1: the firm-edit stop and the requirement rows
  after reads run from the `tool` `execute.before` and `execute.after` hooks
  (they also cover `write`, `shell` edits such as `sed -i`, and `edit` calls
  made inside Code Mode `execute`), the stated-rule note comes from the
  `prompt` session hook, and the idle capture or signoff request is sent from
  the `experimental.idle` hook as a synthetic message. An OpenCode that
  refuses one of those hooks is named in the notice Kibi prints once at load.
  This needs `@opencode/plugin` 2.x (the hooks were checked on 2.4.4 and 2.6.1; the plugin loads on 2.0.32 and later); the 1.19
  preview of the v2 API has no tool or session domain, so there only the
  skills and the prompt guidance load. Syncs triggered by file changes come from completed `edit`,
  `write`, and `patch` tool calls; a `write` is a new file (`file.created`)
  when the file did not exist just before the call. On OpenCode v2.0.32 a plugin can async-iterate
  `event.subscribe()` and will see public bus events, including
  `filesystem.changed`, but the host publishes that event only for the VCS HEAD
  file (creating a branch delivered
  `{ type: "filesystem.changed", data: { file: "<repo>/.git/HEAD", event: "change" } }`).
  A bash `rm` or `mv`, appending to a tracked file, and `git checkout -- <file>`
  produced no `file.created`, `file.edited`, `file.deleted`, or
  `filesystem.changed` event. The SDK's `file.watcher.updated` type is not in
  the v2.0.32 binary, and `file.edited` is only a schema with no publish site.
  Changes from bash, `git checkout`, or an external editor therefore do not
  trigger a Kibi sync. Run `kibi sync` yourself, or rely on the `post-checkout`,
  `post-merge`, and `post-rewrite` hooks installed by `kibi init` (each runs
  `kibi sync`). The next status refresh also picks up the working tree.
  `kibi sync` reads only documents Git tracks (staged is enough), so a new
  document written outside the agent needs `git add` before `kibi sync`
  imports it. Documents written through `kb_upsert` are covered until then.
- v2 has no toast or structured plugin log, so @getkibi/opencode shows no toasts.
  It prints its messages on stderr with a `[kibi-opencode]` prefix, which is the
  server's stderr: you see it with `opencode serve --print-logs` or
  `opencode run --print-logs`, not in `opencode.log` or the TUI. The same
  messages (a failed hook or skill and command registration, and what the v2
  API does not offer) are also appended to
  `kibi-opencode-<uid>/kibi-opencode.log` under the system temp directory
  (`/tmp` unless `TMPDIR` says otherwise); the notice names the exact path.
- **Code Mode:** v2 exposes MCP tools through Code Mode by default. On
  OpenCode v2.0.32 the catalog lists
  `kibi (20 tools, 1 shown)` at level `test` (fewer at level `remember`, or eight with the `core` profile), `search({ query:
  "kibi" })` finds all of them, and the tools are reachable
  through `execute` under `tools.kibi`. To call the native `kibi_*` tools
  directly, set `codemode: false` on a v2-native server entry under
  `mcp.servers`:

  ```json
  {
    "mcp": {
      "servers": {
        "kibi": {
          "type": "local",
          "command": ["npx", "--no-install", "kibi-mcp"],
          "codemode": false
        }
      }
    }
  }
  ```

  Setting `codemode` on a v1-style entry (`mcp.kibi` with `enabled`) has no
  effect: OpenCode v2 migrates v1 entries and drops that key. OpenCode v1 reads
  every key under `mcp` as a server name, so keep this entry in a configuration
  that only OpenCode v2 reads.
- OpenCode v1 and v2 share the same `opencode.db`. To run both on one machine,
  give each its own `XDG_DATA_HOME`, `XDG_STATE_HOME`, `XDG_CACHE_HOME`, and
  `XDG_CONFIG_HOME`.

### Optional: Codex plugin

`@getkibi/codex` is an optional adapter that gives Codex users prepackaged Kibi skills,
hooks, and MCP configuration. It builds on `@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` and does not replace them.

Install through the repo-scoped Kibi marketplace:

```bash
codex plugin marketplace add Looted/kibi
codex
```

Then run `/plugins`, choose **Kibi Plugins**, and install `kibi-codex` (the plugin keeps its id; its npm package is `@getkibi/codex`).

The marketplace lives at `.agents/plugins/marketplace.json` and points Codex at
`./packages/codex`, where the plugin manifest, skills, hooks, and MCP config are
stored. Codex resolves that path relative to the marketplace root. Local
marketplace installs copy the plugin directory as-is. The committed
`bin/hook-runner.mjs` makes lifecycle hooks work from an unbuilt source
checkout; run `bun run build:codex` when you also need refreshed generated
skills or MCP configuration. (Packed npm installs run the build automatically
via `prepack`.)

#### Workspace opt-in rule

The plugin may be installed and enabled globally, but it only activates in
workspaces that opted into Kibi:

- A workspace is opted in when its Kibi project root owns `.kb/manifest.json`
  (the manifest `kibi init` creates). Installing the plugin, having `@getkibi/mcp`
  on `PATH`, or enabling the plugin in `~/.codex/config.toml` never counts.
- Project-root resolution honors the standard `KIBI_WORKSPACE`,
  `KIBI_PROJECT_ROOT`, and `KIBI_ROOT` environment overrides, then walks up
  from the session directory and stops at the first `.kb/manifest.json`
  (opted in) or `.git` boundary (not opted in). Subdirectories of an opted-in
  repository map to that repository; a Git worktree is evaluated by its own
  root and never inherits the main checkout's state; an unrelated enclosing
  repository never leaks opt-in into a nested project.
- In unconfigured workspaces every hook exits successfully and silently —
  no bootstrap prompts, no edit tracking, no reminders, no state writes — and
  the MCP server starts with an empty tool catalog. Nothing is initialized or
  written unless you explicitly ask for it (`kibi init` or the kibi-bootstrap
  skill).
- In opted-in workspaces the plugin behaves as before: hooks warn about direct
  `.kb` edits, track changed paths, and surface freshness/impact reminders at
  session stop, scoped to the workspace they were generated in, so activity in
  one project cannot generate reminders in another.
- Before `apply_patch` (or another edit tool) changes a file whose symbols are
  linked to a requirement, `PreToolUse` adds a short snippet to the agent's
  context: the requirement, what it must keep true (its linked facts), the
  decision behind it (its ADR), and the tests that cover it. It covers up to
  three changed files per call, once per file per session, and a superseded or
  retired requirement is never presented as current.

#### Codex host limitations and the MCP launcher

Codex (verified against `codex-cli 0.153.4`) has no workspace-scoped or
content-conditional activation for plugins or their MCP servers: plugin
enablement is global, and legacy `.codex-plugin` MCP entries support no
placeholder expansion or plugin-root environment. To keep non-Kibi workspaces
free of MCP startup errors, the plugin's `.mcp.json` therefore inlines a
launcher (`node -e`, built from `packages/codex/bin/mcp-launcher.cjs`) that:

- resolves the workspace from the active session cwd and the opt-in rule above;
- serves a silent MCP server with zero tools in unconfigured workspaces;
- probes and proxies the project-local `@getkibi/mcp` (`npx --no-install
  kibi-mcp`, exactly the previous config) in opted-in workspaces, with
  `KIBI_MCP_ATTACH_ROOT` set to the resolved root (it does not pin the server
  the way `KIBI_WORKSPACE` would);
- starts cleanly with a guidance message when an opted-in workspace has no
  resolvable `@getkibi/mcp` executable — the MCP handshake still succeeds, so no
  startup error is reported.

The launcher is a supported stdio server from Codex's point of view; it simply
stays empty unless the workspace opted in.

For local development or npm package smoke testing, you can also install the
adapter package with your project-local dependencies:

```bash
npm install --save-dev @getkibi/codex
```

The official OpenAI Plugin Directory does not currently provide self-serve public
plugin publishing. Use the repo marketplace or a local plugin fixture while
developing/testing.

The installed plugin package contributes:

- `.codex-plugin/plugin.json` manifest
- `assets/` Kibi logo and composer icon assets
- `.mcp.json` MCP config with the inline workspace-opt-in launcher
- `hooks/hooks.json` lifecycle hooks
- `skills/*/SKILL.md` Kibi workflow guidance

#### Trust the hooks in Codex

Installing the plugin does not turn its hooks on. Codex runs a plugin's hooks
only after you trust them:

- Codex asks "Hooks need review" at start. Choose **Trust all and continue**
  (or **Review hooks** to read them first). **Continue without trusting**
  leaves Kibi without hooks: no session brief, read rows, edit notices or Stop
  reminders. The skills and MCP tools still load, so the plugin looks active.
- `codex exec` and other non-interactive runs skip untrusted hooks silently.
  Trust the hooks in the interactive client first; for automation that uses a
  plugin you have vetted, `codex exec --dangerously-bypass-hook-trust` skips
  the review.
- Trust is tied to the installed plugin directory, so any plugin update
  (including `codex plugin marketplace upgrade`) turns the hooks back to
  untrusted. Start Codex interactively after each update and trust them again.
- A session that starts without the Kibi session brief means the hooks are not
  trusted yet.

Review hook trust policy before enabling automatic trust:

- confirm the plugin source and hook paths are expected in your environment
- review local trust settings if your Codex host requires explicit plugin trust
- prefer warning-only behavior and disable automatic trust for unvetted sources

Codex delivers a hook's context to the model together with the tool result, so
context alone cannot stop an edit. On Codex the PreToolUse hook therefore
denies the first edit of code that implements a firm requirement, once per
requirement per session, with a reason that names the rule: the agent asks you
before an edit that breaks it, or makes the same edit again when it keeps the
rule, and the retry goes through. That is the only call Kibi's Codex hooks deny.
A change to the Kibi level or to a requirement's evidence floor is not denied:
the agent is told afterwards to ask you and undo it unless you agree.

Manual MCP fallback (no plugin install required): keep base dependencies and configure
your Codex MCP client directly:

```toml
[mcp_servers.kibi]
command = "npx"
args = ["--no-install", "kibi-mcp"]
```

This fallback is supported for teams that do not use the adapter package.

### Optional: Cursor plugin

`@getkibi/cursor` is an optional adapter that gives Cursor users prepackaged Kibi rules,
skills, commands, MCP configuration, and advisory editor hooks. It builds on
`@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` and does not replace them.

Install from the repo marketplace at `.cursor-plugin/marketplace.json`, which points
at `./plugins/kibi-cursor`. For local development, copy the built plugin into
Cursor's user-plugins directory (symlinks are rejected on WSL):

```bash
./scripts/sync-cursor-plugin-local.sh
```

On WSL workspaces, Cursor reads `~/.cursor/plugins/local` in your Linux home.
Restart Cursor or run **Developer: Reload Window**, then check **Plugins → User**.

You can also install the npm package for smoke testing:

```bash
npm install --save-dev @getkibi/cursor
```

The installed plugin package contributes:

- `.cursor-plugin/plugin.json` manifest
- `mcp.json` MCP config with a launcher that resolves and starts the `@getkibi/mcp` installed in the opened project
- `hooks/hooks.json` advisory lifecycle hooks; before Cursor reads or edits a
  file whose symbols implement a requirement, they show that requirement and
  its tests, and before an edit, what it must keep true and the decision
  behind it
- `rules/*.mdc` workflow and traceability guidance
- `skills/*/SKILL.md` Kibi workflow skills
- `commands/kibi-bootstrap.md` bootstrap command guidance

The plugin launcher runs the consumer project's `@getkibi/mcp` with the opened
workspace as its current directory and with `KIBI_MCP_ATTACH_ROOT` set to that root.
It does not download, bundle, or use a global Kibi runtime. Install the base
packages in each project before enabling the plugin MCP server.

Manual MCP fallback (no plugin install required):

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

See [Cursor Plugins](https://cursor.com/docs/plugins) and `packages/cursor/README.md`
for hook behavior and local testing details.

### Optional: ZCode plugin

`kibi-zcode` is an optional adapter that gives ZCode users prepackaged Kibi skills,
a `/kibi-bootstrap` command, advisory lifecycle hooks, and MCP configuration. It
builds on `@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` and does not replace them.

Local ZCode development, package builds, and tests currently use Linux/WSL.
The launcher retains shell-free runtime handling for Windows npm shims.

Install through the **Kibi** repo marketplace:

1. In ZCode, open **Settings → Plugin Management → Discover**, use the **`+`**
   button, and add the marketplace by its URL:
   `https://raw.githubusercontent.com/Looted/kibi/master/zcode-marketplace.json`
   (use `develop` instead of `master` before the plugin is released on `master`).
   Do not add the `Looted/kibi` repository itself: ZCode reads the repository's
   Claude marketplace (`.claude-plugin/marketplace.json`) first, which lists only
   `kibi-claude`. From a local checkout, add the checkout's
   `zcode-marketplace.json` file instead.
2. Install `kibi-zcode` from the **Kibi** marketplace. New installs are
   enabled by default.

The hook runner ships as the tracked `bin/hook-runner.mjs` bundle, so a
marketplace copy of the repository — GitHub-sourced or a local checkout,
built or not — contains a working hook runner for every lifecycle hook.
`prepack` (the automatic build for packed npm installs) runs only for
`npm pack`/`npm install kibi-zcode` packaging flows; ZCode's marketplace copy
never builds anything, which is why the bundle is committed and drift-checked
in CI.

The installed plugin package contributes:

- `.zcode-plugin/plugin.json` manifest with the inline `mcpServers` entry
- `bin/mcp-launcher.cjs` workspace-gated MCP launcher (resolves @getkibi/mcp, or a legacy kibi-mcp,
  shell-free: the project-local package entry through Node's own resolution,
  then a PATH lookup, with the Windows npm-shim layout handled without a
  command interpreter)
- `hooks/hooks.json` advisory lifecycle hooks (`SessionStart`, `PreToolUse`,
  `PostToolUse`, `Stop`)
- `skills/*/SKILL.md` Kibi workflow skills (frontmatter rewritten for ZCode's
  skill loader; bodies and resources are byte-identical to the canonical
  bundled skills)
- `commands/kibi-bootstrap.md` slash command that routes into the
  `kibi-bootstrap` skill

The plugin follows the same workspace opt-in rule as the Codex adapter: hooks
and the MCP launcher stay completely silent in workspaces whose Kibi project
root does not own `.kb/manifest.json`. In opted-in workspaces, the MCP launcher
proxies the resolved `@getkibi/mcp` with `KIBI_MCP_ATTACH_ROOT` set, and hooks are
advisory only — they warn about direct `.kb` edits, track file mutations per
host session (read-only tool calls never count as changes, and a later edit
invalidates an earlier impact check for that path), and surface
freshness/impact reminders at session stop with workspace-relative paths.
Before an edit of a file linked to a requirement, `PreToolUse` adds the
requirement, what it must keep true, the decision behind it, and its tests to
the agent's context, once per file per session. The hard enforcement gate
remains the `kibi check --staged` git hook installed by `kibi init`.

Manual MCP fallback (no plugin install required):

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

See `packages/zcode/README.md` for the ZCode declaration contract the plugin
targets (hook events, output schema, skill frontmatter rules).

### Optional: OpenClaw plugin

`@getkibi/openclaw` is a native [OpenClaw](https://docs.openclaw.ai) plugin,
verified with OpenClaw 2026.12.20. One Gateway serves an agent that works across
many repositories, so the plugin finds the Kibi project of each tool call. It
fills `workspaceRoot` on `kibi__kb_*` calls, adds the session brief (which once
per Kibi release names the optional plugins that fit the project), edit
requirement context and warnings to tool results, and reminds once about edits no
impact check covered. It warns, and the one call it blocks opens a pull request or marks one ready while an assumption you have not answered is open; otherwise the commit gate blocks.

```bash
npm install -g @getkibi/cli @getkibi/mcp
openclaw plugins install --accept-capabilities npm:@getkibi/openclaw
```

`--accept-capabilities` accepts the hooks the plugin declares (OpenClaw
2026.12.24 refuses the install without it), and the warning that the plugin id
`kibi-openclaw` differs from the npm name is expected.

Register one `kibi` MCP server with `KIBI_MCP_NO_WORKSPACE=1` and
`KIBI_MCP_ROUTABLE_ROOTS` set to the folder that holds your projects, and set
`plugins.entries.kibi-openclaw.hooks.allowConversationAccess` for the
reminders. The
[package README](https://github.com/Looted/kibi/blob/master/packages/openclaw/README.md)
has the configuration and the plugin's limits.

### Optional: Vibe plugin

`kibi-vibe` is an optional Mistral Vibe plugin in Agent Plugins 1.0 format. It
bundles the `kibi` MCP server, the canonical Kibi skills (mirrored under
`skills/`), and fail-open Vibe hooks. It builds on `@getkibi/core`, `@getkibi/cli`,
and `@getkibi/mcp` installed project-locally and does not replace them.

Install from a **local checkout** into the user plugins root, then restart Vibe
or run `/reload`:

```bash
mkdir -p ~/.vibe/plugins && cp -r packages/vibe ~/.vibe/plugins/kibi
```

The plugin contributes `plugin.json`, `mcp.json` (the `kibi` stdio server via
`bin/launch-kibi-mcp.mjs`), `ai.mistral.vibe/hooks.toml` (session-start KB
status, per-prompt KB hits, per-file linked entities), and `skills/*`.

**Windows:** Kibi needs Node.js 22+ and SWI-Prolog 9+. The bundled
SWI-Prolog covers Linux, macOS and Windows x64, so the launcher runs Kibi
natively on Windows by default. A workspace opened as a
`\\wsl.localhost\<distro>\...` UNC path (or any workspace with
`KIBI_FORCE_WSL=1`) runs inside that WSL distribution instead:
`wsl.exe [-d <distro>] --cd <wsl-path> --exec <node> <kibi-bin> [args...]`,
with paths and arguments passed as literal argv entries, never a shell string.
`KIBI_FORCE_DIRECT=1` forces a native spawn. If a WSL workspace needs the
wrap but the distribution has no usable Node.js 22+, the launch fails with a
message saying so instead of falling back to Windows Node.js.

Because Vibe spawns stdio servers with the plugin directory as cwd, not the
session folder, the launcher resolves the workspace from
`KIBI_WORKSPACE`/`KIBI_PROJECT_ROOT`/`KIBI_ROOT`, a `.git`-bounded upward walk
for `.kb/manifest.json`, or a `kibi-workspace.txt` pointer next to the
launcher (ignored when the cwd is inside another Git repository). The pointer
names one workspace, so treat it as a single-project fallback: use
`KIBI_WORKSPACE` to serve several projects. In a direct (non-WSL) launch,
`@getkibi/mcp` still answers each call from the Kibi workspace under the MCP
roots the client declares. When registering the server manually instead of via
the plugin:

```toml
[[mcp_servers]]
name = "kibi"
transport = "stdio"
command = "node"
args = ["<path-to-checkout>/packages/vibe/bin/launch-kibi-mcp.mjs"]
# a cold WSL boot can exceed the 10s default:
startup_timeout_sec = 120
tool_timeout_sec = 300
```

In workspaces without `.kb/manifest.json` the launcher serves a silent
zero-tool MCP server (exit 0) instead of failing the handshake, and the hooks
exit quietly — Kibi stays out of non-Kibi projects. Set
`KIBI_VIBE_LAUNCHER_DEBUG=1` for a per-user launcher log
(`kibi-vibe-launcher.log-<user>`) in the OS temp dir; it also lets the hooks'
child processes print to stderr, which they otherwise keep silent.
See `packages/vibe/README.md` for the full contract and the executable tests
(`packages/vibe/tests/`).

### Optional: portable Agent Plugin

For clients that implement the [Agent Plugins](https://agent-plugins.org) standard and have no Kibi plugin of their own, such as GitHub Copilot and Kiro. The build at `packages/cursor/agent-plugin/` (also shipped in `@getkibi/cursor` as `agent-plugin/`) targets Agent Plugins 1.1.0 and holds `plugin.json`, the Kibi skills, `mcp.json` and `hooks.json` with its bundled handler. The handler is self-contained and runs with `node`, so `node` must be on the client's `PATH`. The project still needs `@getkibi/cli`, `@getkibi/mcp` and `@getkibi/core` installed, and `kibi init` run.

A client that runs the standard's hooks gets:

| Hook event | What Kibi adds |
| --- | --- |
| `SessionStart` | The session brief and, once per Kibi release, the optional plugins that fit the project. |
| `UserPromptSubmit` | The rule note, for a prompt that states a rule or decision. |
| `PostToolUse` | The requirements behind the lines read or the file edited, the notice about an edit of firm code, and warnings about `.kb` edits and a changed Kibi level. |
| `Stop` | One continuation when a stated decision was not recorded or edited source files were not checked. |

The hooks act only in a workspace with a `.kb/` folder and never approve a tool call. The one call they deny opens a pull request or marks one ready while an assumption you have not answered is open; otherwise `kibi check --staged` at commit stays the gate. Agent Plugins gives a hook no way to add context before a tool runs without also approving the call, so notes about an edit arrive after it. Reads, edits and shell commands are recognised from the tool profile the client sends; a client that sends none for a call gets no context for it, and searches have no profile.

Install from the real directory, `packages/cursor/agent-plugin`. The repository's `plugins/kibi-agent-plugin` is a symlink to it for the marketplace, and some clients refuse to copy a symlinked folder.

**GitHub Copilot CLI** installs from a repository subdirectory:

```bash
copilot plugin install Looted/kibi:packages/cursor/agent-plugin
```

**Kiro IDE**: open the Powers panel, choose **Add Custom Power**, then **Import power from a repository URL**, and enter `https://github.com/Looted/kibi/tree/develop/packages/cursor/agent-plugin`. **Kiro CLI** installs from a local directory and runs plugin hooks from version 3.9.0:

```bash
git clone https://github.com/Looted/kibi
kiro-cli powers install ./kibi/packages/cursor/agent-plugin
```

The standard starts a plugin's MCP server in the plugin's own folder, so `mcp.json` runs a bundled launcher (`node ${PLUGIN_ROOT}/bin/mcp-launcher.mjs`) that finds the project and starts its installed `@getkibi/mcp`; it never downloads a package. `KIBI_WORKSPACE` (or `KIBI_PROJECT_ROOT`, `KIBI_ROOT`) names the project when set. Else a working directory outside the plugin is used as it is, for a client that starts the server in the project. Only when started in the plugin's folder does it read the project folder the client names in its environment (GitHub Copilot CLI does), or the shell's `PWD` when none is named. It takes one only when every such variable leads to the same Kibi project; otherwise it asks the client for its MCP roots, without looking for a project around the plugin's folder. A working directory without Kibi also leads to the MCP roots. When none of these names a project, a globally installed `kibi-mcp` serves the tools and each call names its `workspaceRoot`; without one there are no `kb_*` tools.

If the `kb_*` tools are missing or answer for the wrong project, set `KIBI_WORKSPACE` to the project's folder before starting the client. Adding another `kibi` server to the project's MCP configuration does not help in GitHub Copilot CLI: the plugin's `kibi` server takes precedence over a project or user server of the same name. The CLI's JSON routes work in every client.

### Optional: Claude Code plugin

`kibi-claude` is an optional Claude Code adapter. It builds on `@getkibi/core`,
`@getkibi/cli`, and `@getkibi/mcp` and does not replace them. It contributes:

- the workspace-gated Kibi MCP server;
- the seven bundled Kibi skills, invoked as `/kibi-claude:kibi-usage`,
  `/kibi-claude:kibi-bootstrap`, and so on;
- advisory hooks that show the agent requirement and test context before it
  reads or edits linked code (before an edit, also what the requirement must
  keep true and the decision behind it), and remind it once to run an impact
  check before finishing.

The repository root is a Claude Code marketplace, and the hook runner is a
committed self-contained bundle, so a GitHub install needs no build:

```bash
claude plugin marketplace add Looted/kibi
```

```bash
claude plugin install kibi-claude@kibi
```

To try a local checkout without installing, run
`claude --plugin-dir packages/claude` from a Kibi workspace.

The plugin follows the same workspace opt-in rule as the Codex and ZCode
adapters: hooks and the MCP launcher stay completely silent in workspaces
whose project root does not own `.kb/manifest.json`. Hooks read a cached
index of `.kb/symbols.yaml` instead of calling the CLI, so they add tens of
milliseconds per tool call. The hard enforcement gate remains the
`kibi check --staged` git hook installed by `kibi init`. See
`packages/claude/README.md` for exactly what each hook emits and how often.

Cloud sessions (Claude Code on the web and in the desktop app) load the
plugin only when the repository enables it: commit `extraKnownMarketplaces`
for `Looted/kibi` and `"enabledPlugins": {"kibi-claude@kibi": true}` to the
repository's `.claude/settings.json` (the exact snippet is in
`packages/claude/README.md`).

### Optional: Factory Droid plugin

Factory Droid installs Claude Code plugins, so `kibi-claude` is its Kibi plugin:

```bash
droid plugin marketplace add https://github.com/Looted/kibi
```

```bash
droid plugin install kibi-claude@kibi
```

It brings the workspace-gated MCP server, the bundled skills (`kibi-usage` and
the rest) and the same hooks as in Claude Code. Three things differ, because
Droid does:

- Droid does not give the model what a hook says before a tool call, so the
  requirement snippets and the firm-requirement warning arrive right after the
  read, search, shell command or edit. The commit gate still blocks.
- Droid does not give the model a Stop hook's added context, so the stop
  reminder is a `block` decision that continues the turn once.
- Droid reports that it skips the plugin's `MessageDisplay` hook, which only
  redraws signoff views. Run `kibi signoff` to see one.

The hooks apply these to any host whose tool calls carry no `tool_use_id`.
Without the plugin, register the server with
`droid mcp add kibi "npx --no-install kibi-mcp"`.

### Optional: Kilo Code plugin

Kilo Code CLI loads `@getkibi/opencode`, the OpenCode plugin. Install it in the
project and load it from `.kilo/plugin/`; Kilo does not read `.opencode/plugins/`
or `.opencode/plugin/`:

```bash
npm install --save-dev @getkibi/opencode
```

```js
// .kilo/plugin/kibi.js
export { default } from "../../node_modules/@getkibi/opencode/dist/index.js";
```

Add the MCP server to `kilo.json`:

```json
{
  "mcp": {
    "kibi": {
      "type": "local",
      "enabled": true,
      "command": ["npx", "--no-install", "kibi-mcp"]
    }
  }
}
```

A `"plugin": ["@getkibi/opencode"]` entry in `kilo.json` also loads the plugin
and its hooks. Kilo then installs it outside the project and refuses skill files
there (`blocked file reference outside project config scope`), so the bundled
skills do not show in Kilo's skill list; `kb_skills` still loads them. For such
an entry the plugin says when a newer version is published and leaves Kilo's
package cache to you.

### Optional: Antigravity plugin

`kibi-antigravity` is an optional Google Antigravity plugin (`packages/antigravity`). It builds on `@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` and does not replace them. It contributes:

- the workspace-gated Kibi MCP server (which resolves project-local `@getkibi/mcp` immediately in workspace-scoped installs and via MCP `roots/list` in globally installed Marketplace setups; when the client sends no roots and the working directory is not a Kibi project, it still lists Kibi's tools and runs each call in the workspace named by that call's `workspaceRoot`, asking for one when a call names none);
- the seven bundled Kibi skills (`kibi-usage`, `kibi-bootstrap`, `kibi-decisions`, `kibi-traceability`, `kibi-commit-review`, `kibi-freshness`, `kibi-provable-code`);
- always-on workflow rules (`rules/AGENTS.md`);
- lifecycle hooks (`SessionStart`, `PreInvocation`, `PreToolUse`, `PostToolUse`, `Stop`) that inject progressive-disclosure requirement snippets, stamp `workspaceRoot` onto Kibi MCP calls, ask before edits that change code implementing a `firm` requirement (`KIBI_CONFIRM_FIRM_EDITS=0` disables), and remind once at stop about unchecked edits, unrecorded decisions, or pending signoff.

Install globally from GitHub with the Antigravity CLI (`agy`) (use `tree/develop/packages/antigravity` instead of `tree/master/packages/antigravity` if installing before the plugin is released on `master`):

```bash
agy plugin install https://github.com/Looted/kibi/tree/master/packages/antigravity
```

When validating or installing from a local Kibi monorepo checkout, exclude `node_modules` first (`agy plugin install` rejects workspace symlinks pointing outside the plugin directory):

macOS / Linux:

```bash
agy plugin validate --strict ./packages/antigravity
rsync -a --delete --exclude node_modules ./packages/antigravity/ /tmp/kibi-antigravity/
agy plugin install /tmp/kibi-antigravity
rm -rf /tmp/kibi-antigravity
```

Windows (PowerShell):

```powershell
agy plugin validate --strict .\packages\antigravity
$tmp = Join-Path $env:TEMP kibi-antigravity
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $tmp | Out-Null
Get-ChildItem .\packages\antigravity -Exclude node_modules | Copy-Item -Destination $tmp -Recurse
agy plugin install $tmp
Remove-Item -Recurse -Force $tmp
```

To update, reinstall: the Antigravity CLI has no update command for a plugin installed from GitHub. Check the installed version with `agy plugin list`, then run `agy plugin uninstall kibi` and the `agy plugin install` command above, and restart Antigravity sessions.

To share the plugin across a repository via VCS, register it in `.agents/plugins.json`. See `packages/antigravity/README.md` for details.

### Optional: Pi plugin

`@getkibi/pi` is an optional package for the [Pi coding agent](https://github.com/earendil-works/pi). It builds on `@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` installed in the project and does not replace them.

```bash
pi install npm:@getkibi/pi
```

Add `-l` to declare it in the project's `.pi/settings.json` instead of your personal settings; Pi loads project packages once the project is trusted. It contributes:

- the project-local `kibi-mcp` server, registered with Pi's MCP client in a trusted project, with its tools named `mcp__kibi__kb_*` (without it, the agent is told to use the CLI);
- the bundled Kibi skills;
- advisory hooks that add the session brief, note a stated rule, show the linked requirements with each read, search, edit or shell command, warn about edits of firm code, level or evidence changes and direct `.kb/` writes, and remind once before the run ends.

The one call the extension blocks opens a pull request or marks one ready while an assumption you have not answered is open. No other call is blocked or held: Pi delivers each note with the call's result, so the agent reads it after the call has run. The package stays silent in directories without `.kb/`. To connect Pi without it, add the server to `.pi/mcp.json`:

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

### Optional: DeepSeek Harness plugin

`@getkibi/dsh` is an optional plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (dsh). dsh is a developer preview and its plugin interface still changes between releases; the plugin supports dsh `>=0.3.0-rc.4 <0.5.0`.

Install `@getkibi/core`, `@getkibi/cli` and `@getkibi/mcp` in the project, then add the plugin to each dsh profile you use:

```bash
dsh plugin --profile headless add @getkibi/dsh
dsh plugin --profile web add @getkibi/dsh
```

For an agent working in a Kibi repository it adds the session brief, the project-local MCP server (`mcp__kibi__kb_*`), the bundled skills, a note when a prompt states a rule, requirement context around reads, searches, edits and shell commands, and one reminder before a turn ends. It warns, and the one call it denies opens a pull request or marks one ready while an assumption you have not answered is open. dsh takes no added context before a tool call, so an edit's notes arrive with its result. `kibi doctor` compares the version installed in each profile under `$DSH_HOME` (`~/.dsh`) with the release.

### Optional: languages beyond TypeScript and JavaScript

TypeScript and JavaScript symbols are built in. For Python, Go, Rust, Java, C#, PHP, C, C++, Bash, Ruby, GDScript, Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell, Zig, Objective-C, Objective-C++, SWI-Prolog and Terraform/HCL, add the optional `@getkibi/plugin-treesitter` package and the grammar pack of each language the repository uses. Each pack is a small data-only `@getkibi/lang-*` package: `@getkibi/lang-python`, `@getkibi/lang-go`, `@getkibi/lang-rust`, `@getkibi/lang-java`, `@getkibi/lang-csharp`, `@getkibi/lang-php`, `@getkibi/lang-c`, `@getkibi/lang-cpp`, `@getkibi/lang-bash`, `@getkibi/lang-ruby`, `@getkibi/lang-gdscript`, `@getkibi/lang-kotlin`, `@getkibi/lang-swift`, `@getkibi/lang-dart`, `@getkibi/lang-lua`, `@getkibi/lang-scala`, `@getkibi/lang-elixir`, `@getkibi/lang-powershell`, `@getkibi/lang-zig`, `@getkibi/lang-objc`, `@getkibi/lang-objcpp`, `@getkibi/lang-hcl` and `@getkibi/lang-prolog`. `kibi init` and `kibi doctor` name the packs the tracked sources need, at the version the plugin pins. Generated files (`linguist-generated` in `.gitattributes`, or a generator header) count only when the KB references them, and a pack the project does not want can go in `package.json` `kibi.declinedLanguagePacks`; see the [plugin guide](plugin-development.md).

```bash
npm install --save-dev @getkibi/plugin-treesitter @getkibi/lang-python @getkibi/lang-go
```

Then activate it in `package.json`. `kibi.symbol-extractor.v2` gives symbols, their coordinates and the commit gate for those languages; `kibi.reference-extractor.v1` also lets source proofs read what Go, Java, C#, Rust, PHP, C and Bash files import, call and read from the environment, and the values Terraform/HCL files set:

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-treesitter",
        "capabilities": {
          "kibi.symbol-extractor.v2": { "mode": "augment" },
          "kibi.reference-extractor.v1": { "mode": "augment" }
        }
      }
    ]
  }
}
```

A project without a `package.json` (a Go, Rust or Java project, say) creates a minimal one first with `npm init -y`; Kibi reads only its `devDependencies` and `kibi.plugins`. Add `node_modules/` to `.gitignore`. Code and source proofs read TypeScript, JavaScript, Python and SWI-Prolog without the plugin. The [plugin reference](./plugin-development.md) and the [`@getkibi/plugin-treesitter` README](https://www.npmjs.com/package/kibi-plugin-treesitter) cover symbol titles, partial analysis and what each language reads; [proving requirements](./proving-requirements.md) covers what source proofs list and refuse in each language.

### Optional capability plugins

Builtin classification, ontology matching, and symbol extraction need no plugin configuration. Installing an optional package does not activate it.

```text
install package → explicitly activate in package.json → provide required secret/environment → restart long-lived Kibi MCP/client runtime
```

`@getkibi/plugin-jev` is the optional TypeSafe semantic classifier. It is not part of the default Kibi install.

```bash
npm install --save-dev @getkibi/plugin-jev
```

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-jev",
        "capabilities": {
          "kibi.semantic-classifier.v1": {
            "mode": "augment"
          }
        }
      }
    ]
  }
}
```

Set provider secrets through Kibi-owned env files (same resolution for every
harness that starts `kibi` / `@getkibi/mcp` — no Cursor/OpenCode/Codex/ZCode-specific
secret config is required):

```bash
mkdir -p ~/.config/kibi
printf '%s\n' 'TYPESAFE_API_KEY=...' >> ~/.config/kibi/env
```

Optional project override: `<workspace>/.env.kibi`. Existing process environment
variables always win. `KIBI_ENV_FILE` replaces the project file path. A legacy
`<workspace>/.env` is still loaded for compatibility to fill remaining gaps, but
is not preferred (it can pull unrelated app secrets into Kibi). Restart
long-running MCP or host processes after changing env files. Do not put secrets
in `package.json`.

The project file and the legacy `.env` come with the checkout, so Kibi lets
them set only provider secrets and provider settings: `KIBI_JEV_*`, and keys
named like a provider secret or setting (ending in `_API_KEY`, `_KEY`,
`_TOKEN`, `_SECRET`, `_PASSWORD`, `_MODEL`, `_ORG`, `_ORG_ID`,
`_ORGANIZATION`, `_PROJECT`, `_PROJECT_ID` or `_REGION`, such as
`TYPESAFE_API_KEY`). Every other key there is ignored, including variables
that make a process load code, such as `OPENSSL_CONF` or `_JAVA_OPTIONS`, and
provider endpoints (`_URL`, `_ENDPOINT`, such as `TYPESAFE_BASE_URL`), which
would let a cloned repository send the API key you keep in the user env file
to its own server.
That covers any other `KIBI_*` key, such as
`KIBI_NODE_PATH`, `KIBI_SWIPL`, `KIBI_KB_PL_PATH`, `KIBI_RUNTIME_DIR`,
`KIBI_ENV_FILE`, `KIBI_WORKSPACE` or `KIBI_BRANCH`, and process variables such
as `PATH`, `HOME`, `TMPDIR`, `NODE_OPTIONS`, `NODE_*`, `LD_*`, `DYLD_*`,
`BUN_*`, `GIT_*`, `XDG_*`, `SWI_HOME_DIR` and the proxy variables, so a cloned
repository cannot choose what Kibi runs or loads. Each command names the
ignored keys once on stderr (never their values; a line that is not a plain
upper-case variable name is only counted, and a legacy `.env` names only the
Kibi and process keys it tries to set, not your application's own settings).
A quoted value may span lines, as a PEM key does. Set those keys in the process
environment or in `~/.config/kibi/env`, which Kibi applies unfiltered.

Optional settings:

| Variable | Role |
| --- | --- |
| `KIBI_JEV_MODEL` | Model id. Empty is unset. Default `jev-latest`. |
| `KIBI_JEV_TIMEOUT_MS` | Positive integer timeout in milliseconds, at most 120000. A malformed value fails activation with a provider diagnostic. |

Modes:

```text
augment — builtin handles normal cases; external provider helps unresolved/ambiguous cases
replace — configured provider owns the capability; builtin is only failure fallback
shadow — provider runs for comparison but cannot affect canonical output
```

Removing the `kibi.plugins` entry disables the plugin. Restart long-running MCP or host processes after plugin configuration changes. Activating a third-party package grants that package code-execution trust. `permissions` metadata is disclosure, not sandbox enforcement.

`kibi doctor` lists configured packages, capabilities, modes, and dependency declaration without importing plugin packages. For first-party Jev it also reports secret source labels (`process` / `project_env` / `user_env` / `legacy_env` / `missing`) without values, plus effective model and timeout from env. It fails when a known first-party plugin secret is missing. Legacy `.env` sources get a migration hint. Deeper authoring rules live in [plugin-development.md](./plugin-development.md).

### Optional: Global install

Global install is convenient for interactive use across projects, but local install is preferred for reproducibility.

```bash
npm install -g @getkibi/cli @getkibi/mcp @getkibi/core
```

Optional Bun alternative:

```bash
bun add -g @getkibi/cli @getkibi/mcp @getkibi/core
```

If `kibi` is not found afterwards, add the directory printed by `npm config get prefix` (plus `/bin` on macOS and Linux) to your `PATH`.

## Local checkout workflow

When a workspace is intentionally configured to run Kibi from a local checkout,
invoke that checkout's wrapper or binary directly. Do not use `pnpm exec
kibi-mcp` in an application repository unless you intend to run that
repository's installed `node_modules` version. After changing package versions
or local package wiring in a checkout used by another workspace, rebuild before
testing or using OpenCode with those local artifacts:

```bash
bun run build
```

## Troubleshooting Installation

### SWI-Prolog Issues

Start with `npm exec -- kibi doctor`: it reports which SWI-Prolog Kibi chose, from where, and whether every required library loads.

- `could not find a usable SWI-Prolog`: the message names your platform and the platform package that should have supplied it. Add that package (see [If the bundled runtime is missing](#if-the-bundled-runtime-is-missing)), or install SWI-Prolog 9.0+ and put `swipl` on `PATH`, or set `KIBI_SWIPL`.
- `The bundled SWI-Prolog package ... is damaged`: reinstall the platform package, or set `KIBI_SWIPL=system` to use `swipl` from `PATH` meanwhile.
- `KIBI_SWIPL=... is not an executable file` (or is too old): `KIBI_SWIPL` must be the absolute path of a SWI-Prolog 9.0+ executable, or `system`. Unset it to use the bundled build.
- A system SWI-Prolog is installed but ignored: that is the default when the bundled package is present. Set `KIBI_SWIPL=system` to prefer `swipl` from `PATH`.

If you need help with SWI-Prolog itself:

- Refer to the [SWI-Prolog build documentation](https://www.swi-prolog.org/build/) for platform-specific guidance
- Check the [SWI-Prolog FAQ](https://www.swi-prolog.org/FAQ/)
- Report issues on the [SWI-Prolog forum](https://swi-prolog.discourse.group/)

## Next Steps

1. Paste the [agent setup prompt](#recommended-agent-led-setup) into your coding agent. It covers steps 2 to 4.
2. Check the environment: `npm exec -- kibi doctor`
3. Initialize the repository: `npm exec -- kibi init`
4. [Connect your coding agent](../docs-site/content/connect-an-agent.md) and ask it to "Bootstrap Kibi for this repository."
5. Open the health report: `npm exec -- kibi report --open`

The [CLI reference](cli-reference.md) documents every command, and [Troubleshooting](troubleshooting.md) covers recovery.

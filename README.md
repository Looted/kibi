![Kibi Wordmark](assets/wordmark.svg)

[![Status: Beta](https://img.shields.io/badge/status-beta-4c8bf5.svg)](#beta-status)
[![CI](https://github.com/Looted/kibi/actions/workflows/ci.yml/badge.svg)](https://github.com/Looted/kibi/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/Looted/kibi/branch/develop/graph/badge.svg)](https://codecov.io/gh/Looted/kibi)
[![Kibi requirement health](https://getkibi.dev/kibi-report/badge.svg)](https://getkibi.dev/kibi-report/)
[![License: AGPL-3.0-or-later](https://img.shields.io/badge/license-AGPL--3.0--or--later-6f42c1.svg)](LICENSE.md)
[![Glama MCP server](https://glama.ai/mcp/servers/Looted/kibi/badges/score.svg)](https://glama.ai/mcp/servers/Looted/kibi)
[![X @kibi_dev](https://img.shields.io/badge/%40kibi__dev-000000.svg?logo=x&logoColor=white)](https://x.com/kibi_dev)

**Requirements your agent maintains, backed by fresh tests. Break one, and the commit fails.**

<img src="assets/terminal-demo.svg" width="820" alt="Animated terminal: Kibi refuses a contradicting requirement, flags an impossible scenario, an unproven requirement and untraced code, answers a knowledge-base search, and reminds the agent of a requirement before an edit">

<sub>Simplified from what Kibi reports in each case.</sub>

Kibi is a requirements framework for AI coding agents. It stores your decisions and their reasons in your repository, links them to functions and end-to-end tests, refuses conflicting rules, and blocks edits that break earlier intent. You describe product intent in natural language; the agent creates and maintains the structured requirements, scenarios, tests, semantic facts, and code links. Kibi then checks that the implementation remains coherent with that intent and makes every later agent respect it.

Unlike passive memory or retrieval systems, Kibi is designed to place itself in the agent's workflow. The agent does not have to remember to consult a ticket, board, or requirements folder: Kibi's hooks, tools, and validation gates continuously bring the relevant product context back into the work.

**[Documentation](https://getkibi.dev/)** · **[Quick start](https://getkibi.dev/guide/quick-start.html)** · **[Kibi's own health report](https://getkibi.dev/kibi-report/)**

## Why Kibi

Most project knowledge is scattered across prompts, tickets, code, and conversations—and most AI agents eventually forget part of it. Kibi turns that knowledge into an enforceable, branch-local model:

- **Humans maintain intent, not artifacts** — The prompt is the primary authoring interface. Agents own the routine work of creating and evolving requirements, scenarios, tests, facts, and symbol links; humans resolve genuine ambiguity and product decisions.
- **Memory is enforceable** — Symbols need requirement ownership, requirements need complete semantics and scenarios, scenarios need tests, and proof-bearing tests need fresh execution evidence.
- **Two levels: `remember` and `test`** — Choose how hard Kibi holds the agent during `kibi init` (`kibi.level` in `package.json`, or `level` in `.kb/setup.json`). **`test`** (the default) enforces requirements, scenarios, linked tests, and fresh proofs. **`remember`** keeps requirements, reasons, code links, hooks, the firm-edit guard, the commit gate, and contradiction checks while skipping scenarios, tests, and proofs and trimming the MCP tool list to knowledge tools. Changing the level or lowering a requirement's `required_evidence` is guarded as a person-only decision across every host ([Kibi level](https://getkibi.dev/reference/cli.html#kibi-level)).
- **Comment edits need no review** — An edit of only plain comments in code under a firm requirement needs no review, in the languages Kibi reads declarations from. Tool and documentation comments and multi-line block comments still count as code. See [`kibi review-firm-edit`](https://getkibi.dev/reference/cli.html#kibi-review-firm-edit).
- **Outdated decisions are flagged** — When the code a firm requirement governs changed in Git after the change the requirement records (the pull request or commit it cites), Kibi shows the requirement in doubt wherever it shows it, naming that commit and its changeset, so an agent does not cite an outdated decision as support. A person's confirmation that it still holds clears it, and a commit that only renames identifiers in that code is not a reason to doubt it.
- **The agent carries on, you decide before the merge** — When only you can decide (a rule and the code disagree, an edit changes a firm rule, the Kibi level or a requirement's evidence floor moves, or the agent would replace a firm rule without your words), an unattended agent goes ahead with what it recommends and records an assumption, with how to undo that work, never the commit whose behaviour it questions; the commit passes with a warning, while the pull request and the default branch wait for your answer.
- **Rules written after their code say so** — When the code a firm requirement governs got its current behaviour before the requirement was recorded, search, lookups and related writes name that commit and its subject, so a record that was never checked against the code does not read as verified.
- **Old tests on new code** — `kibi proof replay-base --base <ref>` finds the tests that verify a firm requirement and were edited in the same change as the code they cover, then runs each one as it was at the base revision against the new code and reports `passes`, `fails`, `not_runnable` or `skipped`, so a weakened test is not mistaken for a kept rule. It is report only: it never changes an exit code, a receipt or a requirement's status. The pre-commit hook runs the cheap part of it on every commit and prints a warning, never a block, when an edited firm-requirement test lost a check its old version would still catch.
- **A firm rule comes with the others on its code path** — `kb_query`, `kb_search` and `kb_review_firm_edit` list up to five other current requirements linked to the same code path as a firm requirement they show (the same file, the code it calls, the settings it reads), each with its reason, and ask that one question to the person names every one the change touches.
- **Decisions keep what they rest on** — A requirement can record the assumptions it rests on (`rests_on`), such as a stopgap that holds only for now. Search and the hooks show them beside the requirement, and a requirement that replaces it keeps them unless the person says one no longer holds, so the next change can see when a decision stops holding.
- **Replaced decisions keep their reasons** — A requirement that supersedes another carries the reason the earlier one recorded, or drops it on the person's own words; `kb_upsert` and `kb_record` refuse a replacement that does neither and return the call that carries it. `kb_search` and `kb_query` show those earlier reasons beside the current requirement and say "reason not recorded" for one that has none, and a hook that shows a firm requirement with no reason asks the agent to record the person's, if they gave one.
- **Prolog guards against drift** — Typed properties, predicates, and safe rules let deterministic checks expose contradictions, unsupported invention, and incomplete semantics before they become accepted project knowledge.
- **E2E behavior is traceable** — Kibi records what an end-to-end test proves, not merely which lines it happened to execute. You can navigate from a symbol to its requirement or from a test to the scenario and intent it verifies.
- **Intent survives branch changes — and works without Git** — In a Git repository each branch has its own KB snapshot, so feature context stays isolated and is there when you return. Outside Git, Kibi still works on a single local store (without Git hooks or the commit gate) and carries that knowledge onto your new branch automatically after `git init` and `kibi init` ([working without Git](https://getkibi.dev/reference/errors.html#working-without-git-no_git_repository-git_required)).
- **Works across languages** — TypeScript and JavaScript symbols are built in. The optional [`@getkibi/plugin-treesitter`](https://getkibi.dev/reference/plugins.html) adds offline symbol extraction for Python, Go, Rust, Java, C#, PHP, C, C++, Bash, Ruby, GDScript, Kotlin, Swift, Dart, Lua, Scala, Elixir, PowerShell, Zig, Objective-C, Objective-C++, SWI-Prolog, and Terraform/HCL using pinned WASM grammars. Each language installs as a small `@getkibi/lang-*` grammar pack (`@getkibi/lang-python`, `@getkibi/lang-go`, `@getkibi/lang-prolog`, ...), and `kibi doctor` names the ones a repository needs: generated files count only when the KB uses them, and any pack can be declined in `kibi.declinedLanguagePacks`. Generated code (`linguist-generated`, a generator header, or `kibi.generatedPaths` globs) also needs no requirement links in the commit gate unless the KB tracks it. Code and source proofs read TypeScript, JavaScript, Python and SWI-Prolog, so a Prolog project can prove its claims against its own predicates, imports, calls and `pack.pl`. With the plugin active for proofs, source proofs also read what Go, Java, C#, Rust, PHP, C and Bash files import, call and read from the environment, and the property values of PHP, C and Terraform/HCL files, without compiling or running them.
- **Optional UI design guard (experimental)** — [`@getkibi/plugin-ui`](https://getkibi.dev/reference/plugins.html#optional-ui-design-plugin) keeps React and Angular components on their agreed design patterns. Pixels, colours and spacing stay with your linter.
- **Questions in your own words** — `kb_search` answers with five one-line decision cards ranked by the question's words, the words of each decision's facts and implementing symbols, and its meaning: [`@getkibi/plugin-search-hints`](https://getkibi.dev/reference/plugins.html#search-hints-plugin) ships with Kibi and, on by default, scores each decision and the scenarios, tests and facts it links with a small offline model, and lists up to seven more decisions related by meaning. A question the KB cannot answer gets the nearest cards and the words no decision holds, never a claim that nothing governs it, and such an answer (or a low-confidence one) names the cards' subject keys, so a question asked in other words can be matched to them. List the plugin in `kibi.declinedPlugins` to rank by words alone. On platforms the ONNX runtime has a build for (all but Intel Macs), the bundled [`@getkibi/plugin-search-rerank`](https://getkibi.dev/reference/plugins.html#search-rerank-plugin) then reorders the ten leading cards with a small cross-encoder. The first search downloads the model (about 96 MB) and the runtime (about 115 MB, of which 25 to 50 MB stay) once, in the background; `KIBI_SEARCH_RERANK=0` turns it off. The running Kibi engine keeps the model loaded between commands, so each CLI search does not load it again.
- **Keep knowledge local** — KB state lives in your repository's `.kb/` directory and is never sent anywhere. The Kibi packages send anonymous usage statistics, which you can turn off (see [Usage telemetry](https://getkibi.dev/guide/telemetry.html)); the documentation website counts visits with cookieless [Umami](https://umami.is) analytics.

## Kibi compared with other approaches

- **Rules files (`AGENTS.md`, `CLAUDE.md`, Cursor rules)** tell an agent how to work, but nothing checks the code against them and each host reads its own file. Kibi keeps product rules as requirements linked to the code, shows them before every edit, and adds a short section to `AGENTS.md` that points every agent at them.
- **Memory tools** remember what was said; they do not check it. Kibi refuses a requirement that contradicts a current one and shows whether the code still meets each requirement.
- **Spec-driven workflows** write the spec first. Kibi captures requirements from the work itself, and they stay attached to the code after the feature ships.
- **Requirements-traceability tools** depend on people keeping links current. In Kibi the agent maintains them and the commit gate checks them.

The [comparison page](https://getkibi.dev/guide/compare.html) has the details and says when Kibi is more than you need; the [benchmarks page](https://getkibi.dev/guide/benchmarks.html) reports pass rates and token cost on multi-session maintenance tasks.

## Benchmarks

### FenceBench

Across 446 valid [FenceBench](https://github.com/Looted/FenceBench/blob/main/results/papra-opencode-coder-full-page-2026-12.md) runs on Papra (`qwen4-35b-a3b` via OpenCode 2.4.4, Kibi `2026.12.3`), Kibi passed **80% (35/44)** at 108.5k median output tokens, while the other nine setups passed 2–24% at 17k–34k tokens.

<img src="assets/benchmarks-fencebench-outcomes.png" width="820" alt="Stacked bar chart of passed versus failed FenceBench runs and estimated output tokens per passing run: Kibi 35/9 (~136k tok/pass) versus 1–11 passed and 34–43 failed for the other nine setups (~82k–749k tok/pass).">

<sub>These nine arcs were in-sample for Kibi; the other setups ran as shipped. Estimated tokens per pass = median output tokens ÷ pass rate. Full per-arc tables, methodology, and limits are on the [benchmarks page](https://getkibi.dev/guide/benchmarks.html).</sub>

### DolphinBench

On the 600 tasks of [DolphinBench](https://dolphinbench.ai), which scores memory by whether an agent takes the right action, Kibi `2026.12.3` reached **91.8% action accuracy (551/600)** at an estimated $22 total run cost (ingestion plus 600 tasks). The best official leaderboard run of each memory system shown scored 59.2–70.7% at $61–$346.

<img src="assets/benchmarks-dolphinbench.png" width="820" alt="Scatter plot of DolphinBench action accuracy versus total run cost (log scale): Kibi 91.8% (551/600) at an estimated $22; official leaderboard runs: Mem0 70.7% ($96), Hindsight 69.5% ($85), Honcho 68.5% ($143), built-in memory 65.7% ($61), Supermemory 59.2% ($346).">

<sub>Not a like-for-like comparison. Kibi's run is ours, not a leaderboard submission: OpenCode with a local Qwen model and our own harness, 577 fact-bearing sessions ingested, one attempt per task. Its judge was the same local model as the agent, while the leaderboard rows use the official GPT-5.6 Sol judge; checks that never reached the judge were scored as fails. The harness instructions were tuned on earlier spikes that used some of these tests, and a few example search phrases in them also appear in 8 task prompts (no answers). Kibi's cost is an estimate for a local model at an assumed $0.06/$0.36 per million input/output tokens; the other costs are the leaderboard's API bills for its best runs on GPT-5.6 Luna with the Hermes harness.</sub>

## Quick start

Kibi is meant to be set up and driven by your coding agent, so the recommended install is a prompt rather than a list of commands. Kibi requires **Node.js 22+**. SWI-Prolog is bundled: on Linux (x64 or arm64, glibc 2.28+), macOS (Apple silicon or Intel) and native Windows (x64) there is nothing else to install. On other platforms, such as Alpine/musl or Windows arm64 (use WSL), install SWI-Prolog 9.0+ and put `swipl` on your `PATH` ([details](https://getkibi.dev/guide/install.html)).

**Recommended: let your agent set it up.** Paste this into Antigravity, Claude Code, Cursor, Codex, DeepSeek Harness, OpenCode, Mistral Vibe, Pi, ZCode, or any coding agent that can run commands in your repository:

```prompt
Set up Kibi (https://github.com/Looted/kibi) in this repository, then bootstrap its knowledge base.

1. Install: confirm Node.js 22+ is available. With the package manager this repository already uses, add @getkibi/core, @getkibi/cli and @getkibi/mcp as dev dependencies. Do not skip optional dependencies; the bundled SWI-Prolog runtime is one.
2. Initialize: run every `kibi` command through the package manager's local runner (npm: `npm exec -- kibi <command>`). Run `kibi init`; if it reports a problem, run `kibi doctor` and fix what it names. If this platform has no bundled SWI-Prolog, tell me what to install and stop.
3. Connect: register the project-local `kibi-mcp` server for the agent host you are running in, following https://getkibi.dev/guide/connect-an-agent.html. Prefer project-scoped configuration, and ask me before installing a plugin or changing global settings. Until the kb_* tools are visible to you, use Kibi's CLI JSON routes instead.
4. Bootstrap: run `kibi skills load kibi-bootstrap --format markdown` and follow that skill exactly. It starts by asking me where product intent lives outside the code (issue trackers, wikis, specs) and which sources to trust; read them through the connectors you have and cite them. Show me the complete plan and its hash, and write nothing until I approve it.
5. Verify: run `kibi check` and `kibi status`, fix anything they report, and summarize what was added. Do not commit; I will review the changes.
```

What happens next:

1. **Setup.** The agent installs the packages, runs `kibi init`, and connects itself to Kibi.
2. **Interview.** It asks where your product intent already lives (issue trackers such as Jira or YouTrack, wikis, specs) and which of those sources to trust.
3. **Plan.** It reads those sources through the connectors it has and drafts a bootstrap plan. Every requirement in the plan cites the ticket or page it came from. Open questions and conflicts it finds between sources are flagged for you rather than turned into requirements.
4. **Your approval.** It shows you the plan and its hash. Nothing is written until you approve.
5. **Apply and check.** It applies the plan, validates the result, then fills in what the plan could not write, such as scenarios from acceptance criteria and machine-checkable facts for the new requirements. It tells you what it added.

After that, work normally: prompt for features, fixes, and refactors, and the agent keeps requirements, scenarios, tests, and code links in step with the code.

<details>
<summary>Manual installation</summary>

In your repository:

```bash
npm install --save-dev @getkibi/core @getkibi/cli @getkibi/mcp
npm exec -- kibi init
```

`kibi init` creates the `.kb/` layout, asks you to choose a [Kibi level](https://getkibi.dev/reference/cli.html#kibi-level) (`test` recommended, or `remember`; pass `--level remember|test` non-interactively), and installs the Git hooks that keep it in sync (or sets up a single local store if you are outside Git). It never overwrites a hook it did not write; with lefthook, husky or the pre-commit framework it installs none and prints the configuration to add instead. It does not infer product knowledge. So that a fresh clone (a teammate's, a cloud agent's) uses Kibi too, it also writes a Kibi section into `AGENTS.md` (imported from `CLAUDE.md` for Claude Code and from `GEMINI.md` for Gemini CLI) that tells any agent the knowledge base exists and gives it the same change steps every Kibi session opens with (search before changing behaviour, record a stated rule, run the linked tests and the changed-files check before finishing), and adds a `prepare` step that installs the hooks when dependencies are installed; the first Kibi query in a clone compiles the branch's store from the committed knowledge. Each of these can be turned off ([setup choices](https://getkibi.dev/reference/cli.html#setup-choices)). [Connect your coding agent](#connect-your-coding-agent), then ask it:

> **Bootstrap Kibi for this repository.**

pnpm, Yarn, and Bun work the same way through their local runners. The [installation guide](https://getkibi.dev/guide/install.html) has their equivalents, how Kibi finds SWI-Prolog, and package-manager caveats. `npm exec -- kibi doctor` tells you whether everything is in place.

</details>

**Upgrading.** After updating the Kibi packages, run `kibi migrate` (or ask your agent to). It shows what would change and applies nothing until you approve; the [CLI reference](https://getkibi.dev/reference/cli.html#kibi-migrate) covers each schema version.

**Versions.** Each release has one Kibi release version, such as `2026.11.0`, that names its exact package set and declares the KB schema it uses. `kibi --version` and `kibi doctor` show it, and doctor warns when installed packages come from different releases. When a newer `@getkibi/cli` is out, the CLI says so in one stderr line at a terminal (checked at most daily in the background, silent in CI, JSON output and agent runs, off with `KIBI_UPDATE_CHECK=0`), and `kibi doctor` reports it for every host. See [Kibi release versions](https://getkibi.dev/guide/install.html#kibi-release-versions).

## Connect your coding agent

The setup prompt above does this step for you. To do it by hand: every client starts the same project-local `@getkibi/mcp` server (`npx --no-install kibi-mcp`, stdio, working directory = your repository). Optional plugins add bundled skills and hooks on top. The server's instructions and the Kibi section `kibi init` writes into `AGENTS.md` give the input of `kb_record` and of a new requirement's `kb_upsert` in one line each, so an agent can make its first write before it loads a skill.

<details>
<summary>Antigravity</summary>

Install the optional `kibi-antigravity` plugin (bundled skills, always-on workflow rules, workspace-gated MCP server with automatic `roots/list` workspace discovery for global installs, and lifecycle hooks that inject requirement context, prompt before edits to firm requirements, and remind once at stop):

```bash
agy plugin install https://github.com/Looted/kibi/tree/master/packages/antigravity
```

For workspace-scoped dogfooding or team sharing inside a repository, point `.agents/plugins.json` at the plugin directory (see the [Antigravity plugin guide](https://getkibi.dev/guide/install.html#optional-antigravity-plugin)). Without the plugin, add `npx --no-install kibi-mcp` to `~/.gemini/config/mcp_config.json`.

</details>

<details>
<summary>Claude Code</summary>

Install the optional `kibi-claude` plugin from this repository's marketplace. It brings the MCP server, the bundled skills, and hooks that show the agent the linked requirements, what they must keep true, and the decision behind them before it reads or edits code, including through shell commands. The [agent connection guide](https://getkibi.dev/guide/connect-an-agent.html) has the details:

```bash
claude plugin marketplace add Looted/kibi
```

```bash
claude plugin install kibi-claude@kibi
```

Without the plugin, register the server for the project:

```bash
claude mcp add --scope project kibi -- npx --no-install kibi-mcp
```

</details>

<details>
<summary>Cursor</summary>

Add Kibi to `.cursor/mcp.json`:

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

The optional `@getkibi/cursor` plugin adds rules, bundled skills, commands, and advisory hooks that show the same requirement context as the Claude Code plugin before reads and edits of linked code. See the [Cursor plugin guide](https://getkibi.dev/guide/install.html#optional-cursor-plugin).

</details>

<details>
<summary>Codex</summary>

```bash
codex mcp add kibi -- npx --no-install kibi-mcp
```

The optional `@getkibi/codex` plugin bundles Kibi skills, MCP configuration, and hooks that bring the linked requirement into the agent's context before it changes code and hold the first edit of firm code once. Add the Kibi repository marketplace, open Codex, then run `/plugins`, choose **Kibi Plugins**, and install `kibi-codex`:

```bash
codex plugin marketplace add Looted/kibi
```

The repository marketplace is not the official OpenAI Plugin Directory; self-serve plugin publishing is not available there yet. Manual MCP configuration remains fully supported.

</details>

<details>
<summary>DeepSeek Harness (dsh)</summary>

Add the optional `@getkibi/dsh` plugin to the dsh profile you use. In a Kibi repository it gives each agent the session brief, the project-local MCP server, the bundled skills, requirement context around reads, searches, edits and shell commands, and one reminder before a turn ends. It only warns. dsh is a developer preview; see the [package README](packages/dsh/README.md) for the supported versions.

```bash
dsh plugin --profile headless add @getkibi/dsh
```

</details>

<details>
<summary>OpenCode</summary>

Add Kibi to `opencode.json`. The optional `@getkibi/opencode` plugin adds prompt guidance (including what a requirement linked to the file being edited must keep true), the bundled Kibi skills as native OpenCode skills (`kibi-usage` and the rest, listed in the skill tool), background maintenance and, on OpenCode v1 and 2.x, the decision hooks the other plugins run: a message that states a rule gets a `kb_record` capture template, an edit of code that implements a firm requirement is stopped once so the agent asks the person first, and a session that changed source and recorded nothing is asked once to record the decision:

```json
{
  "mcp": {
    "kibi": {
      "type": "local",
      "enabled": true,
      "command": ["npx", "--no-install", "kibi-mcp"]
    }
  },
  "plugin": ["@getkibi/opencode"]
}
```

</details>

<details>
<summary>OpenClaw</summary>

Install the `@getkibi/openclaw` plugin and register one Kibi MCP server for the Gateway. One OpenClaw agent works across many repositories, so the plugin finds the Kibi project of each tool call, sends `kibi__kb_*` calls to it, and warns about edits without blocking them. The one call it blocks opens a pull request or marks one ready while an assumption you have not answered is open. The [package README](packages/openclaw/README.md) has the exact configuration.

```bash
npm install -g @getkibi/cli @getkibi/mcp
openclaw plugins install --accept-capabilities npm:@getkibi/openclaw
```

</details>

<details>
<summary>Pi</summary>

Install the optional `@getkibi/pi` package. It registers the project-local `kibi-mcp` server with Pi's MCP client, brings the bundled skills, and adds advisory hooks: a session brief, the rule note for a prompt that states a rule, the linked requirements with each read, search, edit or shell command, warnings for edits of firm code and level or evidence changes, and one reminder before the run ends. The one tool call it blocks opens a pull request or marks one ready while an assumption you have not answered is open:

```bash
pi install npm:@getkibi/pi
```

Without the package, add `npx --no-install kibi-mcp` to `.pi/mcp.json`. See the [Pi plugin guide](https://getkibi.dev/guide/install.html#optional-pi-plugin).

</details>

<details>
<summary>VS Code</summary>

Add Kibi to `.vscode/mcp.json`:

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

</details>

<details>
<summary>Factory Droid</summary>

Droid installs Claude Code plugins, so the `kibi-claude` plugin runs there too, with the MCP server, the bundled skills and the hooks. Droid shows no hook output before a tool call, so the requirement snippets arrive right after the read, search or edit, and the stop reminder sends the agent back for one more turn. Droid also warns that it skips the plugin's `MessageDisplay` hook, which only redraws signoff views:

```bash
droid plugin marketplace add https://github.com/Looted/kibi
```

```bash
droid plugin install kibi-claude@kibi
```

Without the plugin, register the server:

```bash
droid mcp add kibi "npx --no-install kibi-mcp"
```

</details>

<details>
<summary>Kilo Code</summary>

Kilo Code CLI loads the `@getkibi/opencode` plugin. Install it in the project:

```bash
npm install --save-dev @getkibi/opencode
```

Load it from `.kilo/plugin/` (Kilo does not read `.opencode/plugins/`):

```js
// .kilo/plugin/kibi.js
export { default } from "../../node_modules/@getkibi/opencode/dist/index.js";
```

Then add the server to `kilo.json`:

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

A `"plugin": ["@getkibi/opencode"]` entry also loads the hooks, but Kilo refuses skill files outside the project, so the bundled skills are then reachable only through `kb_skills`.

</details>

<details>
<summary>Mistral Vibe</summary>

Install the optional `kibi-vibe` plugin (Agent Plugins 1.0 format) from a local checkout into the project's `.vibe/plugins/kibi` (the project must be a trusted folder), then restart Vibe or run `/reload`. It brings the MCP server, the bundled skills, and fail-open hooks that show KB status at session start, the rule note for a prompt that states a rule, the entities linked to a file after it is read or edited, and that hold an edit of a firm requirement's code once, before it lands, until the agent records its review:

```bash
mkdir -p .vibe/plugins && cp -r packages/vibe .vibe/plugins/kibi
```

Vibe starts a plugin's MCP server in the plugin's own folder and offers it no MCP roots, so a user-scope copy (`~/.vibe/plugins/kibi`) finds the project only through `KIBI_WORKSPACE` or a `kibi-workspace.txt` pointer.

On Windows the launcher runs the project-local `@getkibi/mcp` natively with the bundled SWI-Prolog, and wraps the call in `wsl.exe --exec` (never a shell string) only for a `\\wsl.localhost\<distro>` workspace or with `KIBI_FORCE_WSL=1`; on Linux/macOS it spawns the project-local `@getkibi/mcp` directly. See the [Vibe plugin guide](https://getkibi.dev/guide/install.html#optional-vibe-plugin).

Without the plugin, register the server in `~/.vibe/config.toml`:

```toml
[[mcp_servers]]
name = "kibi"
transport = "stdio"
command = "node"
args = ["<path-to-packages/vibe>/bin/launch-kibi-mcp.mjs"]
startup_timeout_sec = 120
tool_timeout_sec = 300
```

</details>

<details>
<summary>GitHub Copilot, Kiro and other Agent Plugins clients</summary>

`packages/cursor/agent-plugin/` is a portable [Agent Plugins 1.1.0](https://agent-plugins.org) build: the Kibi skills, the MCP server entry and hooks. In a client that runs the standard's hooks, the agent gets the session brief, the rule note for a prompt that states a rule, the requirements behind the code it reads or edits, and one reminder before the turn ends. The hooks add context and never approve a tool call. The one call they deny opens a pull request or marks one ready while an assumption you have not answered is open. Context arrives after a tool call, so the note about an edit of firm code follows the edit.

GitHub Copilot CLI:

```bash
copilot plugin install Looted/kibi:packages/cursor/agent-plugin
```

Kiro: in the Powers panel choose **Add Custom Power**, then **Import power from a repository URL**, with `https://github.com/Looted/kibi/tree/develop/packages/cursor/agent-plugin`. Kiro CLI runs plugin hooks from 3.9.0.

The project still needs `@getkibi/cli`, `@getkibi/mcp` and `@getkibi/core`. See the [portable plugin guide](https://getkibi.dev/guide/install.html#optional-portable-agent-plugin).

</details>

<details>
<summary>ZCode and other MCP clients</summary>

Any stdio MCP client works with `command: npx`, `args: --no-install kibi-mcp`. ZCode also has an optional plugin, installed from the Kibi marketplace or a local checkout, whose edit hook shows the same requirement context as the Claude Code plugin; see the [ZCode plugin guide](https://getkibi.dev/guide/install.html#optional-zcode-plugin). Agents without MCP can use the same operations through the CLI's JSON routes.

</details>

### What your agent gets

Every surface opens a session with the same short brief: search for the recorded intent before changing behaviour, record the person's decisions with their reason, run the commit check before finishing, and treat a request that would make a recorded rule false or defeat its why as a question. The host plugins add it at session start, and the MCP server returns it in its `initialize` instructions and in `kb_status`, so an MCP client without hooks reads it too.

Kibi's skill subsystem gives the agent seven bundled skills that teach it how to work with Kibi (including `kibi-provable-code`, on writing code whose rules Kibi can prove; omitted from the default list at level `remember`), so you do not paste a long system prompt, and the MCP tools (`kb_search`, `kb_query`, `kb_record`, `kb_upsert`, `kb_check`, `kb_status`, `kb_skills` and the rest — 20 tools at level `test`, trimmed to knowledge tools at level `remember`, or the eight core tools with `KIBI_MCP_TOOLS=core`) do the work, keeping every MCP and CLI JSON result within a 24,000-character budget. Reading or searching linked code also injects compact requirement rows for the symbols in view, and for linked symbols of other files that the lines in view call, on every supported host. The main skill, `kibi-usage`, is a short arc of about 3k characters (search for prior intent, edit, record the decision, check, commit); its topic guidance, such as modeling claims or changing someone else's KB, loads only when the task needs it:

- **Plain-language answers.** Ask "what governs checkout rounding?" and `kb_search` returns the current requirements with what each says and why it exists (its recorded reason, who gave it and when), the tests and decisions behind them, and what Kibi's checks say about each.
- **A review of every change.** `kb_check` on the files the agent touched quotes the requirements that code implements and flags new code no requirement covers.
- **Safe writes.** Every write can be previewed first, and a plan you approve lands in full or not at all.
- **Other repositories' knowledge, read-only.** Declare a repository your code depends on in `.kb/dependencies.json`, pin it with `kibi deps lock`, and `kb_search` (or `kibi search --kb <name>`) answers from that repository's own KB at the pinned commit. Its KB stays separate from yours, is never written to, and can be on an older KB schema (6 or later).

The [MCP reference](https://getkibi.dev/reference/mcp.html) lists every tool. Generic agents can start from [agent onboarding](https://getkibi.dev/reference/agent-onboarding.html).

## See how strong each guarantee is

```bash
npm exec -- kibi report --open
```

`kibi report` writes a self-contained `kibi-report/index.html` and `kibi-report/badge.svg` from one coverage snapshot. `% tested` is the share of current requirements with fresh end-to-end evidence on the current code; the report lists what is tested, what is missing evidence, what contradicts, and what has gone stale.

Every requirement also carries an evidence level, so no guarantee reads stronger than what backs it: **proved** (every claim of the requirement holds for every case, backed by fresh certificates from an `exhaustive`, `typecheck`, `arithmetic`, `smt`, `rule`, `state_machine`, `regex` or `source` proof contract that names the claim, which a separate checker re-checks; claims need not be numbers: permission rules, every-member properties, state transitions, states that can never be reached, required fields and string formats are decided exactly against the code, and a `source` proof checks routes, database schemas, configuration, validators and code references that Kibi reads from the project itself), **tested** (fresh end-to-end receipts cover every linked scenario), **asserted** (a person stands behind it, but nothing current checks it) and **unverified** (an agent wrote it and no person approved it). `kibi coverage` returns `evidenceLevel` per requirement and `summary.evidenceLevels` counts; the report and `kibi signoff` show it next to firmness. See [the proof ladder](https://getkibi.dev/guide/proof-ladder.html), [proving requirements](https://getkibi.dev/reference/proving.html#certificate-proof-kinds) for the certificate proof kinds, and [reading the report](https://getkibi.dev/guide/reading-the-report.html).

A typed claim also has edges. A requirement that bounds a count or closes a set is not tested until a scenario assumes the value past the bound (or outside the set) and expects it refused, and `kibi coverage --cases` lists those cases. Beside them it reports the claim's mutants: the claim changed the way a slightly wrong requirement would read it (another comparison, the bound moved by one, another set operator, a member dropped), each one equivalent (no value tells it apart), killed by a linked scenario, or survived with the value and expected outcome of the scenario that would tell it apart. Mutants are reported only and change no status. A test can also record the inputs it ran (`recordCaseWitness`, or a JSON line appended to the file `kibi prove` names), and `kibi proof explain` and `kibi coverage --cases` then show which tests observed each case and surviving mutant, and any observation that contradicts the claim; observations are report-only too.

The knowledge base itself is checked the same way. `kibi check` (and `kb_check` for agents) proves that the facts your requirements state are consistent (one value satisfies every fact on a property, every decision has one outcome) and that stored rules are stratified, and leaves a certificate for each answer that a small separate checker re-checks. It also catches facts that contradict only together, which pairwise checks miss. A contradiction comes back as the smallest set of facts that cannot hold at once; anything it cannot compare is reported as unresolved, never as consistent.

Before you sign off on a change, `kibi signoff` shows the requirements it adds, rewrites or affects, each quoted with its firmness, proof state and evidence level, with a change of the Kibi level or a lowered evidence floor listed as a decision only you make, and `kibi signoff --questions` numbers the decisions waiting for you next to the rule each one would change. Open assumptions, and code an agent recorded as contradicting a firm requirement, are listed before the requirements with the question for you. Agents put the view in their reply as plain Markdown, so it renders wherever the agent writes, including chat apps and cloud sessions where replies go through a messaging tool; the same view is a self-contained page in `.kb/briefs/signoff/latest.html`. Claude Code, Cursor, ZCode and OpenCode add a `/kibi-signoff` command, OpenCode draws the view as a card, VS Code opens it in a panel, and the agent hooks ask for it once a session has written requirements.

To publish the report and a clickable badge on GitHub Pages, run `npm exec -- kibi init --github`, then enable **Settings → Pages → Source → GitHub Actions**. The [GitHub integration guide](https://getkibi.dev/guide/github-integration.html) covers the [report workflow](docs/examples/github/kibi-report.yml), badge-only publishing, and a [CI action](docs/examples/github/kibi-kb-merge.yml) that keeps pull requests mergeable when only Kibi's own files conflict, which GitHub's own merge check cannot resolve. Symbol line positions are never committed: every `kibi sync` derives them into a gitignored cache, so two branches that edit the same source file do not conflict over them. `kibi sync` also follows a rename: when a commit renames a linked function, class, method or constant without otherwise changing it, the symbol record takes the new name and keeps its links, and the sync output lists what moved. When one source cannot compile (invalid front matter, a requirement without a proposition inventory, an untracked file edited outside Kibi), `kibi sync` quarantines that source instead of refusing the whole sync: every other source compiles, the sync exits 0 and lists the source with its fix, and `kibi check` and the pre-commit gate block on it until it is fixed. A requirement that `kb_record` or `kb_upsert` leaves linked only to configuration files comes back with the functions that read those settings, so the one that applies the rule can be linked too.

For day-to-day inspection and test generation, `kibi status`, `kibi search`, `kibi gaps`, `kibi coverage`, `kibi derive-test-plan` (`kibi testgen`, a test plan for a requirement or ADR: its obligations, `kb_upsert` drafts, the symbols tests must not mock and a failing test template), and `kibi check` are in the [CLI reference](https://getkibi.dev/reference/cli.html).

## How it works

Kibi combines probabilistic interpretation with deterministic verification:

```text
Human prompt
    |
    v
Agent updates code and product knowledge
    |
    v
Requirements + semantic facts/rules + scenarios + tests + symbol links
    |
    v
Prolog coherence checks + traceability gates + fresh E2E evidence
    |
    v
Tested result or explicit, repairable gaps
```

The agent never writes arbitrary Prolog as trusted truth. It works through typed facts, predicate schemas, and safe logic representations; Kibi validates those encodings before the Prolog layer uses them for inference.

### What Kibi enforces

Kibi maintains a canonical traceability and proof chain:

```mermaid
%%{init: {"flowchart": {"curve": "basis", "nodeSpacing": 40, "rankSpacing": 70}} }%%
flowchart LR
    subgraph code["Your code"]
        direction TB
        SYM["⚙️ <b>Production code</b>"]
        TSYM["🧾 <b>Test code</b>"]
    end

    subgraph intent["Intent"]
        direction TB
        REQ["📋 <b>Requirement</b><br/><small>what it must do, and why</small>"]
        FACT["🔣 <b>Facts and rules</b><br/><small>typed, Prolog-checked</small>"]
    end

    subgraph behaviour["Behaviour"]
        direction TB
        SCEN["🎬 <b>Scenario</b><br/><small>given / when / then</small>"]
        TEST["🧪 <b>Test</b>"]
    end

    EV[("✅ <b>Fresh evidence</b><br/><small>bound to the commit</small>")]

    SYM == implements ==> REQ
    REQ -- "requires_property<br/>requires_predicate" --> FACT
    REQ == specified_by ==> SCEN
    SCEN == verified_by ==> TEST
    SYM -. covered_by .-> TEST
    TSYM -- executable_for --> TEST
    TEST == receipts ==> EV

    classDef intent fill:#ede9fe,stroke:#7c3aed,stroke-width:2px,color:#2e1065
    classDef behaviour fill:#dbeafe,stroke:#2563eb,stroke-width:2px,color:#172554
    classDef code fill:#fef3c7,stroke:#d97706,stroke-width:2px,color:#451a03
    classDef evidence fill:#dcfce7,stroke:#16a34a,stroke-width:2px,color:#052e16
    class REQ,FACT intent
    class SCEN,TEST behaviour
    class SYM,TSYM code
    class EV evidence
    style code fill:transparent,stroke:#d97706,stroke-dasharray:4 4,color:#b45309
    style intent fill:transparent,stroke:#7c3aed,stroke-dasharray:4 4,color:#6d28d9
    style behaviour fill:transparent,stroke:#2563eb,stroke-dasharray:4 4,color:#1d4ed8
    linkStyle default stroke:#64748b
```

For a requirement to be tested end to end rather than merely documented:

- A secret value is never written into the knowledge base: a write, an approved plan or a staged `.kb/` file that holds a recognizable password, token or key is refused, naming the field and not the value. A secret written in ordinary words is not detected.
- Every behavioral production symbol must trace to the requirement it implements. A schema constant or type can be recorded with a non-behavioral `symbol_role` and no link. When the pre-commit hook refuses a new declaration that nothing owns, it prints one block for it: the requirements the rest of its file implements, each with a paste-ready `kb_upsert` input (`implementedBy` with `coveredBy`), and Kibi never picks one.
- Every normative requirement clause must be modeled as typed facts or stay explicitly unresolved.
- Requirements must be specified by scenarios, and tests must verify those scenarios. A success scenario that assumes something a current requirement forbids blocks proof.
- Executable test symbols must identify the code that actually performs the verification.
- Proof-bearing production symbols must be covered by qualifying tests, and the pre-commit hook applies the same rule as the full check.
- `kibi check --staged` (and `kb_check`) now itself refuses a `.kb/symbols.yaml` out of its canonical layout, which the managed hook already did through `kibi check-generated`. It also refuses a link to an entity a merge deleted and a merge that drops a firm requirement's code link, and warns about any other code link a merge drops.
- The pre-commit hook judges a commit only on the declarations it adds or changes, so an older repository whose KB records only its deciding code can adopt Kibi without first recording every declaration. `kibi check` counts the unrecorded rest as non-blocking symbol debt on its one-line verdict (`kibi check --symbol-debt` lists it), and every commit that touches it records it.
- `kibi check --changed` (`kb_check` with `changed: true` for agents) gives the pre-commit hook's verdict on every current change before anything is staged, without touching the index, and every finding says whether it blocks the commit (`blocks: "commit"`), the merge (`"merge"`) or nothing (`"none"`). The agent hooks recommend it after each edit.
- End-to-end evidence must be fresh and bound to the current code snapshot, so CI and a local checkout of the same commit agree.

That makes questions answerable in both directions: which requirement owns this symbol, what this E2E test actually verifies, which requirements lack a scenario or current evidence, and whether two current requirements contradict each other. Code coverage alone cannot answer them: it shows that a test touched a line, not which product behavior was exercised.

### Prolog as the safety layer

Suppose the product defines exactly three user roles. Once that constraint is encoded as a strict property or predicate, an agent cannot quietly invent a fourth role and treat it as established intent: Kibi can surface the contradiction or missing authorization deterministically.

Kibi does not report "no conflict" when it could not tell. Numeric constraints are compared exactly ("greater than 0" conflicts with "equals 0"), an allow and a deny for the same action contradict, and anything Kibi cannot model is reported as unresolved for the agent to review, never as a clean pass.

Prolog does not decide whether the original human intent was correct. It verifies the knowledge that was encoded, while Kibi keeps ambiguity, missing ontology, incomplete grounding, and stale evidence explicit instead of calling them proof.

### Why this is possible now

Traditional knowledge bases required specialists to design ontologies, write formal logic, and maintain every mapping by hand. LLMs change the economics of that authoring step, and Kibi and Prolog supply the discipline:

| Participant | Strength and responsibility |
| --- | --- |
| Human | States product intent and resolves real ambiguity or policy choices |
| AI agent | Maps intent to the codebase and maintains requirements, scenarios, tests, facts, and symbol links |
| Kibi + Prolog | Validates schemas, checks coherence and contradictions, enforces traceability, and evaluates proof evidence |

The result uses LLM strengths to address LLM weaknesses: limited memory, hallucination, context drift, and the loss of the product-to-code mapping traditionally spread across product owners, ticket systems, and planning boards.

### What Kibi models

Eight entity types: `req`, `scenario`, `test`, `fact`, `adr`, `flag`, `event`, and `symbol`. The [entity schema](https://getkibi.dev/reference/entity-schema.html) has the complete model.

Every entity records who authored it, a person or an agent, and advisory checks list agent-written requirements no person has approved.

Requirements and ADRs also say how firmly they were decided. A `firm` rule is one a person stated: it points at their words, the agent asks before changing it, and Kibi refuses to rewrite it quietly. A `default` choice can be revisited on evidence, and `exploratory` marks a guess. Every supersede has to say why it changed. `kibi supersede --input -` does a supersede in two calls: the first returns a plan and writes nothing, the second (with the plan's hash) moves every link, scenario and test to the new requirement, closes the old one, and applies everything or nothing; it lists the source lines that tag the old requirement and never edits source files. A requirement whose behavior is gone without a replacement is `retired` with a reason, so it stops governing; a `closed` one is done and still holds. [How Kibi works](https://getkibi.dev/guide/how-it-works.html) has the details.

When the agent records a rule you stated, one `kb_record` call (`kibi record --input -` without MCP) takes the rule, your reason, who said it, your words and the code that implements it. Kibi turns that into one `kb_upsert` write, checked exactly as a hand-written one, and returns the commit gate's verdict on the result: whether a commit would pass and which findings block it. The result lists what the checks still need (the subject the rule is about, a scenario, a test) as ready calls, and names the current requirements on the same terms, so an older version of the rule is superseded rather than left beside the new one. Facts, links, updates and other modeling stay on `kb_upsert`.

## Packages

Install `@getkibi/core`, `@getkibi/cli`, and `@getkibi/mcp` in the project. Everything else is optional.

| Package | Role |
| --- | --- |
| `@getkibi/core` | Prolog-backed knowledge graph, inference, and validation |
| `@getkibi/cli` | Human, agent, automation, and Git-hook interface |
| `@getkibi/mcp` | MCP surface exposing the public Kibi operation contracts |
| `kibi-antigravity` | Antigravity rules, skills, MCP (`roots/list` + worktree routing), read/search/edit requirement context, firm-edit and level/floor guards, and stop reminders |
| `kibi-claude` | Claude Code skills, MCP, read/search/edit requirement context, firm-edit and level/floor prompts, and advisory hooks (plugin marketplace) |
| `@getkibi/cursor` | Cursor rules, skills, MCP, read/search/edit requirement context, level/floor guards, and advisory hooks |
| `@getkibi/codex` | Codex skills, MCP, read/search/edit requirement context, level/floor guards, and lifecycle hooks |
| `@getkibi/dsh` | DeepSeek Harness skills, MCP, session brief, read/search/edit requirement context, decision and level/floor notes, and one reminder |
| `@getkibi/opencode` | OpenCode skills, guidance (read/search/edit requirement context, decision and level/floor hooks) and background maintenance |
| `@getkibi/openclaw` | OpenClaw native plugin: skills, per-project Kibi MCP routing, edit requirement context, firm-edit and level/floor warnings, and one stop reminder across projects |
| `@getkibi/pi` | Pi skills, MCP, read/search/edit requirement context, firm-edit and level/floor warnings, and stop reminders |
| `kibi-zcode` | ZCode skills, command, MCP, read/search/edit requirement context, level/floor guards, and advisory hooks (marketplace or local checkout) |
| `kibi-vibe` | Mistral Vibe skills, MCP with automatic native/WSL runtime detection, read/search/edit requirement context, and decision/level-guard hooks (local checkout) |
| `kibi-vscode` | VS Code knowledge explorer and traceability view |
| `@getkibi/plugin-sdk` | Protocol types and validators for [capability plugins](https://getkibi.dev/reference/plugins.html) |
| `@getkibi/plugin-builtin` | Default semantic, ontology, and TypeScript symbol capabilities |
| `@getkibi/plugin-jev` | Optional TypeSafe Jev semantic classifier (needs `TYPESAFE_API_KEY`; an alternative to `@getkibi/plugin-local-semantic`) |
| `@getkibi/plugin-treesitter` | Optional offline multi-language symbol extraction (tree-sitter queries; each grammar is a `@getkibi/lang-*` pack) |
| `@getkibi/lang-*` | Data-only grammar packs for `@getkibi/plugin-treesitter`: `python`, `go`, `rust`, `java`, `csharp`, `php`, `c`, `cpp`, `bash`, `ruby`, `gdscript`, `kotlin`, `swift`, `dart`, `lua`, `scala`, `elixir`, `powershell`, `zig`, `objc`, `objcpp`, `hcl`, `prolog` |
| `@getkibi/plugin-ui` | Experimental check policy keeping UI components on their agreed design patterns |
| `@getkibi/plugin-search-hints` | Default offline meaning ranking for every `kb_search` (opt out with `kibi.declinedPlugins`) |
| `@getkibi/plugin-search-rerank` | Default cross-encoder reordering of the leading `kb_search` cards; downloads its ONNX runtime and model on first use (opt out with `KIBI_SEARCH_RERANK=0`) |
| `@getkibi/plugin-local-semantic` | Optional offline zero-API-key neural classifier, subject/property alignment, and 78-schema ontology pack (`KLSM v3`) for requirement modeling and `kb_plan_bootstrap` |
| `@getkibi/plugin-onboarding` | Optional offline zero-API-key neural onboarding harvester (`KLOM v1`) for `kb_plan_bootstrap` (non-modal Markdown spans, undocumented code invariants without source literals, and cross-modal symbol/test traceability) |
| `@getkibi/plugin-sql` | Optional reader of the objects Postgres and SQLite migrations leave behind: it runs them in memory and names each table, column, constraint, policy, trigger, function, view, type and sequence. A source proof of `format: sql` needs it, and so does linking a requirement to one of those objects |
| `@getkibi/swipl` | Bundled SWI-Prolog runtime; the matching platform build installs automatically |

When an optional plugin fits your repository, Kibi says so: bootstrap offers it, and a project set up before an upgrade hears it from `kibi status`, `kibi doctor` and, once per Kibi release, its agent's session start. The agent asks you once and records your answer in `package.json`.

## Documentation

The guide and reference are published at **<https://getkibi.dev/>**. Language models can start from the [documentation index](https://getkibi.dev/llms.txt), or read the guide in one file, [llms-full.txt](https://getkibi.dev/llms-full.txt), and the reference in [llms-reference.txt](https://getkibi.dev/llms-reference.txt).

- Use cases: [keep every coding agent on the same requirements](https://getkibi.dev/guide/consistent-agents.html), [enforce the rules in AGENTS.md](https://getkibi.dev/guide/enforce-agents-md.html), and [prove that an agent's change meets a requirement](https://getkibi.dev/guide/prove-agent-changes.html)
- [Installation](https://getkibi.dev/guide/install.html) — the bundled SWI-Prolog runtime, package managers, plugins, and verification
- [How Kibi works](https://getkibi.dev/guide/how-it-works.html) and [the proof ladder](https://getkibi.dev/guide/proof-ladder.html)
- [Proving requirements](https://getkibi.dev/reference/proving.html) — proof contracts, `kibi prove`, and receipts
- [CLI reference](https://getkibi.dev/reference/cli.html) and [MCP reference](https://getkibi.dev/reference/mcp.html)
- [Entity schema](https://getkibi.dev/reference/entity-schema.html) and [inference rules](https://getkibi.dev/reference/inference-rules.html)
- [Architecture](https://getkibi.dev/reference/architecture.html) — storage, branch isolation, and data flow
- [Troubleshooting](https://getkibi.dev/guide/troubleshooting.html)
- [Usage telemetry](https://getkibi.dev/guide/telemetry.html) — what anonymous statistics Kibi sends and how to turn them off

## Beta status

Kibi is in beta and ready for use in real projects. Public interfaces may still evolve before 1.0, so pin exact package versions when reproducibility matters.

Kibi sends anonymous usage statistics (operation names, durations, error categories, versions and the commit Kibi was built from, never code, paths, queries or KB content) to help prioritize fixes. Turn them off with `kibi telemetry disable`, `KIBI_TELEMETRY=0` or `DO_NOT_TRACK=1`; see [Usage telemetry](https://getkibi.dev/guide/telemetry.html).

Kibi is licensed under [AGPL-3.0-or-later](LICENSE.md). Contributions are welcome under the [Contributor License Agreement](CLA.md); see [CONTRIBUTING.md](CONTRIBUTING.md).

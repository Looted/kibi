# kibi-opencode

## 3.7.1

### Patch Changes

- 0412121: **On OpenCode 2.x the plugin now notes a stated rule and sends the idle reminders.** A prompt that states a rule ("totals must not be rounded") gets the same `kb_record` capture note after the first source edit as on OpenCode 1, and a session that changed source and recorded nothing is asked once to record the decision or run `kibi signoff` when it goes idle. Before this, OpenCode 2 sessions had neither, and nothing said so.

  Technical summary: `registerSessionDecisionBridge` registers `session.hook("prompt")` (the admitted prompt's text goes to the v1 `chat.message` hook as a text part) and `session.hook("experimental.idle")` (a `session.idle` event goes to the v1 `event` hook, skipped while the idle payload lists background work, because OpenCode runs the hook again when that work ends). `legacyInputFromV2Context` supplies `sendPrompt`, which sends the reminder through `session.synthetic` (so it is not read back as a stated rule), else `session.prompt`. A session hook the host refuses is now named by `missingV2Domains` in the one notice Kibi prints at load, instead of only a missing `session` domain. The OpenCode 1.19 preview keeps its behaviour: no session domain, v1 hooks carry the decisions.

- 0412121: **The OpenCode install guide and plugin README now describe OpenCode 1.x and 2.x accurately.** They said the firm-edit stop and the decision hooks were off on OpenCode 2, and that the plugin registers only skills there; both were out of date. They now say what 2.x supports, that the config key is `plugin` on 1.x and `plugins` on 2.x, and that the "load the project's installed version" re-export file loads nothing in a 2.x git worktree session, where an absolute directory entry in `plugins` works instead.

  Technical summary: `docs/install.md`, `packages/opencode/README.md`, the root README, `docs-site/content` and `docs/cli-reference.md` updated; no code change.

- 0412121: **On OpenCode 2.x Kibi's failure messages can be found.** OpenCode 2 shows a plugin's stderr only with `--print-logs`, not in `opencode.log` or the terminal UI, so a skill, command or hook that failed to register was invisible. Kibi now also appends those messages, and the notice about what OpenCode 2 does not offer, to `kibi-opencode-<uid>/kibi-opencode.log` under the system temp directory, and the notice names the path.

  Technical summary: `logger.ts` gains `operationalLogFile()` and `setLogFile()`; `error()` (the operational channel) appends a timestamped line when a file is set, and the log restarts once it passes 256 KiB. The v2 `setup` sets the file when the v1 entry is not also loaded. Advisory logging is unchanged. OpenCode 2's plugin context offers no log domain (`app` has only `name`, `version` and `channel`), so there is no host log to use.

- 0412121: **On OpenCode 2.x a `write` that creates a file is now treated as a new file.** It was reported as an edit, so the new-file advisory and the file-creation lifecycle rule never applied there.

  Technical summary: OpenCode 2's `write` result is `{ output: "Created file successfully: …" }`, so the v1 `existed` flag was never present. The `execute.before` bridge (now registered whenever the plugin has an `event` hook) records whether the target file exists just before each `write` (`createWriteTracker`), and `legacyEventsFromToolExecution` emits `file.created` from that check; without it, the `existed` flag and then a `Created file` output line are used.

- 3a77696: **The OpenCode plugin loads on OpenCode 2.x again.** In 2026.12.2 the plugin crashed while OpenCode 2.4 and later loaded it ("draft.source is not a function") and OpenCode disabled it, so those users had no Kibi hooks at all. The plugin now loads, the firm-requirement edit hold and the requirement rows after reads work, and Kibi's skills are added through OpenCode 2's skill editor, once each. OpenCode 2 publishes its plugin API as `@opencode/plugin` (not `@opencode-ai/plugin`), and its skill editor takes skills one by one instead of a directory source.

  Technical summary: `registerSkills` feature-detects the editor: `source` (the `@opencode-ai/plugin` 1.19 preview) adds the skills directory, `add` (`@opencode/plugin` 2.x `SkillEditor`) adds each bundled skill (`bundledSkills` in `kibi-skills.ts`, id and name from the front matter, absolute `SKILL.md` path, body as content) unless `list`/`get` already has it, and an editor with neither is left alone. Every transform callback Kibi registers (skill, agent, command) now goes through `guardTransform`, which logs a throw or rejection with its domain and swallows it, because `createV2Setup`'s `attempt` cannot catch an error raised later inside OpenCode and one bad domain disabled the whole plugin.

- Updated dependencies [7e68440]
  - @getkibi/agent-core@0.18.1

## 3.7.0

### Minor Changes

- e5e5459: **Kibi's skills show up in OpenCode's skill list.** The OpenCode plugin now registers `kibi-usage`, `kibi-decisions`, `kibi-bootstrap` and the other bundled skills as native OpenCode skills, so an agent finds them without calling `kb_skills`. Update the plugin; nothing else to configure. OpenCode v1 gets them through its `skills.paths` setting and OpenCode v2 through its `skill` domain.

  Technical summary: the plugin's `config` hook (now always registered; the `/kibi-bootstrap` command is still added only where the host supports it) adds the package's `skills` folder to `skills.paths` (the only shape OpenCode's configuration has; a `skills` setting of another shape is left alone), keeping the paths and URLs the user listed. On OpenCode v2, which has no config hook, `createV2Setup` registers the folder with `skill.transform` as a `{ type: "directory", path }` source. The folder is a generated mirror (`sync-agent-skills.ts --target opencode`, frontmatter `name` set to the skill id as OpenCode requires), shipped in the package and drift-checked in CI (`check:skills`).

### Patch Changes

- 5bb0955: **Reads and edits show the firm requirements of the code that uses them.** When an agent reads a source file, the requirement rows now also name, as `used by <symbol> (<file>)`, the current firm requirements of linked code that imports that file, and before an edit the same requirements come as a `Downstream consumers with firm requirements:` block. Before, only the requirements of the code in view (and of what it calls) were shown, so a rule held by a module that depends on the file, such as a share link that must survive a document being trashed, surfaced only after the edit broke it.

  A read adds at most two downstream rows, after the rows of the code itself and within the same row and character caps. A requirement is shown once per session, whether a read row or an edit named it first. A file imported by more than six linked files is skipped, so a common module does not flood every edit; imports are resolved for JavaScript and TypeScript sources only. The edit note shares the edit snippet's character budget, and OpenCode and Vibe, which have no edit snippet, add it to the held-edit notice of a firm requirement.

  Technical summary: new `downstream-consumers` module with a reverse-import lookup over the KB-linked files; `readContext` takes `downstream` rows and `hookReadRows` finds them for directly read files; `downstreamEditNote`, `claimDownstreamNote`, `withDownstreamNote`, `downstreamEditText` and `snippetBudgetWith` in `snippets`; `editKnowledgeContext` takes `workspaceRoot` and `files`.

  The downstream rows are chosen by relevance: requirements whose title or statement share more words with the symbols being read or edited (and, for an edit, the file's name) come first, then direct importers before module consumers, then consumers that reference a symbol in view, then by id. Large indexes are scanned most relevant first, up to 1,500 consumer files, so a late importer is no longer skipped.

- 1dc3c5a: **An `apply_patch` or whole-file write is checked symbol by symbol for firm requirements.** Codex's `apply_patch` and the `write` and `apply_patch` tools of OpenCode (and a `content` write on the other hosts) held or noticed the whole file, so an edit in a function with no rule was told to review the firm rules of the other functions in that file. The hook now reads the changed lines from the patch hunks, or from the difference between the file and the new content, and names only the symbols those lines touch, as it already did for `Edit`. A patch that adds, deletes or moves a file, or whose lines it cannot find, still counts as touching the whole file.

  Technical summary: `editFocus` in `agent-core/src/snippets.ts` takes an optional `base` and derives ranges from `apply_patch` sections (`parsePatchSections`, moved to `path-policy.ts`) and from `content` writes (shared leading and trailing lines trimmed); the Codex, ZCode and OpenCode hooks pass their base directory, and OpenCode computes the focus for every edit tool, not only `edit`.

- ccefc7c: **A supersede counts as recording a rule.** The hooks on every host now treat an applied `kb_supersede` (a call with `approvedPlanHash`, or `kibi supersede` in a shell) as a knowledge-base write: a session that edits source and then supersedes a requirement is no longer told at Stop that it recorded nothing (on Codex that blocked the turn), and it gets the signoff reminder for the requirement it wrote. A plan-only call and a dry run still count for nothing.

  Technical summary: `effectiveKbOperation` maps an applied `kb_supersede` to `kb_upsert`, `isRequirementUpsert` accepts its payload and the `kibi supersede` shell form, and the `supersede` CLI route is read as a `kb_upsert` like `record`.

- 1dc3c5a: **`npm install @getkibi/opencode` no longer warns about the Node version.** The TUI toolkit `@opentui/core` (which needs Node 26.4 or newer) was a hard dependency, so every install on Node 22 to 26.3, the versions this plugin supports, printed an `EBADENGINE` warning. It is now an optional dependency: npm skips it where it cannot run, and OpenCode (Bun) installs it as before. Only the signoff card in OpenCode's terminal UI uses it; the plugin itself never loads it.

  Technical summary: `@opentui/core` moves to `optionalDependencies` and `@opentui/solid` (which depends on `@opentui/core`, and is only used for JSX types in the build) to `devDependencies`; the server entry imports neither.

- ccefc7c: **OpenCode v2's `shell` tool counts for CLI writes.** A rule recorded with `kibi record` (or any KB write through the CLI) in OpenCode's `shell` tool is now recognised like one in `bash`, so the session is not asked at idle to record a rule it already recorded.

  Technical summary: `afterTool` in `decision-hooks.ts` reads the Kibi CLI operation from both `bash` and `shell`.

- ccefc7c: **Kibi's skills are registered in the shape OpenCode reads.** With no `skills` setting, the plugin wrote a list that OpenCode's configuration does not have (`skills` is `{ paths, urls }`), so the bundled skills did not appear in the skill list. It now writes `skills.paths`, and on OpenCode v2 it registers the skills folder through the `skill` domain, which v2 reads instead of the config hook.

  Technical summary: `registerKibiSkills` writes the object form only and leaves a list or other shape alone; `createV2Setup` calls `skill.transform` with a `{ type: "directory", path }` source (`skillDirectorySource`). Not run against a real OpenCode; the shapes are those of `@opencode-ai/sdk` and `@opencode-ai/plugin` 1.19.6.

- 8c25845: **On OpenCode v2, the notes Kibi adds after a tool call now reach the agent.** The read rows that Kibi appends after a tool call were built but never copied into the result OpenCode v2 hands to the model, so the agent saw none of them. They are now added to the tool result, whether its content is a list of text parts, a string, or only structured output. Failed tool calls and calls with no note are left unchanged.

  OpenCode v2 offers no prompt or idle hook to plugins (its plugin context has no `chat.message` or `session.idle` equivalent), so the rule-capture notes that depend on them (the held-rule note after a source edit, the `kb_record` capture template, and the idle reminders to record or sign off) work on OpenCode v1 only. On v2 the session guidance and the bundled skills still tell the agent to record a stated rule with `kb_record`, and `kibi check --staged` still gates the commit.

- 634302a: **The `shell` tool is guarded like `bash` in OpenCode.** The plugin's firm-requirement edit stop treats the `shell` tool like `bash`, so shell edits are held once, and `read` accepts a `path` argument as well as `filePath`. The v2 entry carries a `tool.execute.before` bridge for hosts whose v2 context offers a tool domain; OpenCode's published v2 plugin API (1.19.6) has none, so the stop runs through the v1 entry (see the `opencode-v2-published-api` changeset).
- 6c8b073: **The OpenCode v2 entry no longer fails when OpenCode starts it.** OpenCode 1.19 calls both plugin entries in one process. The v2 `setup` expected a `location`, `session` and `tool` domain that OpenCode's published v2 plugin API (`@opencode-ai/plugin` 1.19.6) does not have, so it threw before registering anything, and the skills never appeared on v2. It now runs on the domains that exist (`agent`, `skill`, `command`): the skills folder is registered, and where the v1 entry is not loaded in the process, Kibi's prompt guidance is added to each visible agent's system text. v2 has no tool before/after, prompt or idle hook, so the firm-requirement edit hold, requirement rows after reads and the rule-capture reminders work on OpenCode v1 only; when v2 is the only entry loaded, Kibi says so once in the log. The `/kibi-bootstrap` command is not added on v2, whose command registry cannot add commands.

  Technical summary: `legacyInputFromV2Context` falls back to the working directory; `registerAgentGuidance` runs the legacy system-transform hook on each visible agent through `agent.transform`; `registerCommands` skips a draft with no `add`; `load-state.ts` records that the v1 entry ran, so the v2 setup adds only skills when it did. Checked by loading the packed plugin in OpenCode 1.19.6: `opencode run` fires the v1 hooks (`config`, `chat.message`, `experimental.chat.system.transform`, `chat.params`, `event`) and also calls `setup` with the domains `options, agent, aisdk, catalog, command, integration, plugin, reference, skill`.

- 1dc3c5a: **The operation-access skill states the real MCP tool count.** The bundled `kibi-usage` reference said the MCP catalog has 18 tools; it has 20, and eight under the `core` profile. The skill's numbers and the `core` tool list now come from the tool registry when the skill is generated, so they cannot drift again.

  Technical summary: `scripts/generate-operation-access.ts` reads `MCP_TOOL_ORDER` and `DEFAULT_PROFILE_TOOLS` (now exported from `mcp/src/tools-config.ts`) instead of fixed text; the canonical skill and every mirror are regenerated.

- e4e1520: **`kb_record` reads a reason sent inside `properties`.** `why` and `dropsReason` found in `properties` are moved to the top level and listed in `aliasesApplied`, instead of the record being refused as missing its reason. `kb_upsert` still refuses them as misplaced, and the "Corrected input" it shows is now the input as sent, with the field moved in the retry.
- 1eed363: **Requirements record what they rest on.** A requirement can list the assumptions it depends on in `rests_on`, they carry over when it is superseded, and search and hooks show them. Run `kibi migrate` to move to KB schema 21.

  A requirement can now record what it rests on. `rests_on` (KB schema 21; `restsOn` in `kb_record`) lists each assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Assumptions now survive a replacement: a requirement that supersedes others keeps their assumptions unless its write sets `rests_on`, and when such a write leaves one out, `kb_upsert` warns and names it. A reason that reads like a stopgap, written with nothing in `rests_on`, gets a note that the assumption belongs there.

  `kb_search` cards add a `rests on:` line for a current requirement, the search answer lists `restsOn` with each governing requirement, and the hooks' requirement rows name what a requirement rests on. A cut reason or decision excerpt now keeps its closing sentence after the opening sentences that fit, within the same limit, because a reason often ends on what it depends on.

  A commit that restates a requirement's statement now counts as the change the requirement records, so the requirement is no longer shown in doubt because of the commit that changed its code and restated it. The read hooks now head their rows "Kibi requirements linked to the code in view:" and remind once per session that these are the rules of the code in view, not every rule of the task.

  Run `kibi migrate` to move a knowledge base to schema 21; nothing is rewritten. Kibi releases before schema 21 drop `rests_on` when they rewrite a requirement, so everyone on a project needs this release or later.

- 9a71fdb: **The session brief and the Kibi skills tell an agent to record the condition itself in `restsOn`.** A rule a person makes conditional ("for now", "until ...", "since ...") now has its `restsOn` entry hold what must stay true for the rule to hold, in their words (for example "every customer has under 200 records"), not the cue words, which only show that a condition was stated. The `kibi-usage` and `kibi-decisions` skills, the session brief and the `rests_on` field descriptions say so.
- 6dd7f29: **Skills cover conditions, reading search results and replacing firm rules.** The `kibi-usage` and `kibi-decisions` skills and the session brief now cover the steps that went wrong most often in benchmark runs. A condition the person puts on a rule ("for now", "until ...", "since nobody ...") goes in `restsOn` on the same `kb_record`, in their words, and a task that touches the condition of a governing rule's `rests on` raises it before changing code. They say where the rule is in a search result (`data.answer.governing[]`: `id`, `statement`, `why.text`, `restsOn`, `firmness`), to read those fields whole over MCP and CLI JSON, and to search again with the task's own terms, or raise `limit` or pass `offset`, when the result is truncated and no returned rule covers them. Hook rows are the rules of the code in view: a rule governs a request only if its statement covers the behaviour asked for. `kibi-decisions` gives one working recipe with exact payloads for replacing a firm rule (one `kb_upsert` of the new requirement with `origin.ref`, the `supersedes` link and `## Why this changed`, then closing the old one; not `kb_record` first, which writes a firm requirement the next write cannot change) and the error a firm requirement's `kb_upsert` returns without `origin.ref`. At level `remember` the skills ask only for the steps a result's `nextActions` lists and `kb_model` only when listed. They close with `kb_check` with `changed: true`, fix every blocking finding on what the agent wrote (including ones its own write introduced) and re-run until `commitAllowed` is true; `kb_check` with `rules` is a probe, not the closing check. A rule that shows `restsOn` is raised before changing code unless the person's message is the one changing that rule. The session brief, and so the managed section of `AGENTS.md`, gains three short lines for the first three points.
- 1dc3c5a: **The skills describe what the hooks show now.** The `kibi-usage` hook-snippets guide gave "at most 3 rows" in the form `<title> — <symbol>`; it now lists the real limits (3 per event, 5 for a whole file, 10 per session) and every row form and marker the hooks print (`; why:`, `via`, `used by`, `[firm, in doubt: …]`, `[firm, contradicted]`), and says when a requirement is shown again. `kibi-decisions` no longer calls `kb_supersede` "a CLI route": it is an MCP tool and a CLI route.

  Technical summary: canonical skill text under `packages/runtime/src/skills`, mirrors regenerated with `sync-agent-skills.ts`.

- a082b26: **Skills point at the ready-made firm-edit reviews.** The `kibi-decisions` skill now says that the reviews to fill for a `firm_edit_unreviewed` finding are in `evidence.reviewInput` of the `kb_check` or `kibi check --staged --format json` result, so agents no longer pull them out of the suggestion text, and that the result of `kb_review_firm_edit` already includes the changed check on the reviewed files, so no separate check is needed right after it.

  Technical summary: `kibi-decisions` is 1.17.4; the mirrors are regenerated with `bun run sync:agent-skills`.

- e4e1520: **`kb_upsert` and `kb_validate_upsert` accept a link-only write.** `properties` is no longer required, so a write that only adds relationships needs just `type` and `id`.
- Updated dependencies [066ac02]
- Updated dependencies [b0b6f6c]
- Updated dependencies [4d6ac5f]
- Updated dependencies [eb82be7]
- Updated dependencies [eb82be7]
- Updated dependencies [b0b6f6c]
- Updated dependencies [b2d6e8a]
- Updated dependencies [da43f51]
- Updated dependencies [c570eb4]
- Updated dependencies [cba465a]
- Updated dependencies [65f89bd]
- Updated dependencies [44e0874]
- Updated dependencies [e4e1520]
- Updated dependencies [5bb0955]
- Updated dependencies [dd19141]
- Updated dependencies [092045a]
- Updated dependencies [4429e3a]
- Updated dependencies [4973d20]
- Updated dependencies [320e868]
- Updated dependencies [1dc3c5a]
- Updated dependencies [4dc2160]
- Updated dependencies [5b46a2e]
- Updated dependencies [ac85dc5]
- Updated dependencies [ccefc7c]
- Updated dependencies [a0b75c3]
- Updated dependencies [c5dff8e]
- Updated dependencies [b0b6f6c]
- Updated dependencies [1dc3c5a]
- Updated dependencies [d53f8ba]
- Updated dependencies [b723cd9]
- Updated dependencies [5dcfbff]
- Updated dependencies [e4e1520]
- Updated dependencies [914a2a0]
- Updated dependencies [b0b6f6c]
- Updated dependencies [8b629be]
- Updated dependencies [224c8d6]
- Updated dependencies [066ac02]
- Updated dependencies [bf0c5fd]
- Updated dependencies [64a64a5]
- Updated dependencies [408262f]
- Updated dependencies [a9318d0]
- Updated dependencies [e4e1520]
- Updated dependencies [d30e88f]
- Updated dependencies [d53f8ba]
- Updated dependencies [afe5e80]
- Updated dependencies [b0b6f6c]
- Updated dependencies [1eed363]
- Updated dependencies [637de1b]
- Updated dependencies [43f41d9]
- Updated dependencies [9a71fdb]
- Updated dependencies [8699549]
- Updated dependencies [96c40df]
- Updated dependencies [9d3e432]
- Updated dependencies [11c6c40]
- Updated dependencies [2c6c1ec]
- Updated dependencies [df55485]
- Updated dependencies [9d3e432]
- Updated dependencies [a0d896c]
- Updated dependencies [6dd7f29]
- Updated dependencies [1dc3c5a]
- Updated dependencies [a082b26]
- Updated dependencies [b0b6f6c]
- Updated dependencies [0b9fbe7]
- Updated dependencies [1623673]
- Updated dependencies [5d13e61]
- Updated dependencies [6186207]
- Updated dependencies [e4e1520]
- Updated dependencies [e4e1520]
- Updated dependencies [3859a4d]
- Updated dependencies [e4e1520]
- Updated dependencies [519da4b]
- Updated dependencies [876f0ac]
- Updated dependencies [1603b26]
- Updated dependencies [79a94f8]
- Updated dependencies [11c6c40]
- Updated dependencies [cba465a]
- Updated dependencies [94fdaa6]
- Updated dependencies [e4e1520]
- Updated dependencies [5b46a2e]
- Updated dependencies [e4e1520]
  - @getkibi/agent-core@0.18.0
  - @getkibi/runtime@2.36.0

## 3.6.1

### Patch Changes

- 01d37e5: The READMEs and developer notes of the Codex, Cursor and OpenCode packages now name the `@getkibi` packages to install, so copying their install lines gives the current packages instead of the unscoped ones.
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
  - @getkibi/runtime@2.35.1
  - @getkibi/agent-core@0.17.1

## 3.6.0

### Minor Changes

- 1abb284: A firm requirement that the code already contradicts can now be recorded as in doubt, so it is no longer cited as support for a change:
  - `kb_review_firm_edit` takes a `contradicted` verdict (with `statementVersion` and a note on what the code does) when the code before the edit already says something other than a current firm requirement. It is stored under `.kb/code-contradictions/`, apart from the firm-edit receipts.
  - While it is open, `kb_search` leads the requirement's card with the doubt, hooks in every harness label the requirement as contradicted, the firm-edit note shows the recorded note beside the statement, and `keeps` is refused for it.
  - `kibi check --staged` reports `firm_requirement_contradicted` and `kb_check` reports the new `firm-requirement-contradicted` rule, both blocking, until the person decides: supersede or restate the requirement with their words, or record a `holds` verdict with their words in `requestQuote`.
  - The firm-edit note, the commit gate's `firm_edit_unreviewed` suggestion and the `kibi-decisions` skill now separate the two cases: `changes` when the edit makes the statement false, `contradicted` when the code already did.

- ae0494f: A `keeps` firm-edit receipt now attests the requirement's whole current statement, not just the edit:
  - Firm-edit notes in every harness quote the full current statement of each firm requirement they name (up to four), with a short statement version, and say that `keeps` means the code after the edit does everything the statement says. When the edit makes any part false, the verdict is `changes`: name the part to the person and propose superseding the requirement.
  - `kb_review_firm_edit` refuses a `keeps` review unless it carries `statementVersion`, the version of the requirement's current statement. The refusal quotes each such statement with its version, so one retry is enough on any host or from the CLI. A `changes` review needs no version.
  - The commit gate's `firm_edit_unreviewed` and `firm_edit_breaks_rule` findings show the statement's version and ask for it in the review input.

- All Kibi npm packages now publish under the `@getkibi` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, the host packages, plugins and grammar packs). The commands (`kibi`, `kibi-mcp`), the MCP Registry server id (`io.github.Looted/kibi-mcp`) and the KB format are unchanged. Move a project by replacing the old packages with the new ones; the install guide's "Moving to @getkibi packages" section has the steps.
  - This release publishes the old unscoped names one last time as forwarding packages that install and run the matching `@getkibi` version (`kibi-cli`, `kibi-mcp`, the host packages and the plugins), so `npm update` moves an old install onto the new code. Running `kibi` or `kibi-mcp` through one prints a one-line notice on stderr; `KIBI_SILENCE_MIGRATION_NOTICE=1` hides it. `kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages have no code to forward and get no new version. Every old name is marked deprecated on npm with a link to the guide.
  - The Claude Code, Codex, Cursor, ZCode, Vibe and Antigravity launchers and the MCP workspace router find `@getkibi/mcp` and still accept a project that installs only `kibi-mcp`.
  - `kibi-plugin-*` and `kibi-lang-*` names in `package.json` `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` are read as the matching `@getkibi` package, and a plugin installed only under its old name loads from the `@getkibi` package it forwards to.
  - The OpenCode plugin reads `@getkibi/opencode` and `kibi-opencode` entries in `opencode.json`, updates the package the entry names, and tells a `kibi-opencode` entry to switch.
  - The Codex and Cursor packages declare `@getkibi/cli` and `@getkibi/mcp` as peer dependencies.

- 41583d4: Fewer wasted round trips when an agent works on code a firm requirement governs:
  - Firm-edit notes in every harness now end with the exact `kb_review_firm_edit` input for the touched symbols (requirement, file, symbol), leaving the verdict and the note for the agent.
  - `kb_review_firm_edit` now returns the commit gate's verdict on the reviewed files with the new receipts (`check`, or `checkError` when the gate cannot run), and every harness's hooks count that call as the impact check of those files, so no separate `kb_check` is asked for.
  - `kb_upsert` and `kb_validate_upsert` now report every schema error of an entity or relationship in one rejection instead of one per call, leaving out errors that only repeat another.

### Patch Changes

- 88931a5: kibi-opencode now depends on `@opencode-ai/plugin` 1.19.6 and `@opentui/core` / `@opentui/solid` 0.9.9. The other packages only raise their `semver` development dependency to 7.8.6; their published code is unchanged.
- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- 3754059: npm package pages now say what each package does and who it is for. `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, the Codex, Cursor and OpenCode plugins, `kibi-plugin-sdk` and `kibi-plugin-builtin` have descriptions that name Kibi as the requirements framework for AI coding agents and gain npm `keywords` (requirements, requirements traceability, AI coding agents, MCP and the agent hosts they serve); the VS Code extension gains the same search keywords. The MCP registry entry for `kibi-mcp` now opens with the same definition.
- 5a784c4: Kibi now describes itself everywhere the way the landing page does: a requirements framework for AI coding agents. The documentation's opening page, the README and package READMEs, the npm package descriptions, the MCP server description, and the Codex, Antigravity, Cursor and Mistral Vibe plugin listings no longer call it an "agent-native requirements compiler" or a "queryable knowledge base".
- Updated dependencies [88931a5]
- Updated dependencies [9b05bd9]
- Updated dependencies [e108b93]
- Updated dependencies [664c28b]
- Updated dependencies [1abb284]
- Updated dependencies [ae0494f]
- Updated dependencies [3754059]
- Updated dependencies
- Updated dependencies [8f66efc]
- Updated dependencies [41583d4]
  - @getkibi/agent-core@0.17.0
  - @getkibi/runtime@2.35.0

## 3.5.0

### Minor Changes

- da54a73: The person now decides two changes the agent used to be able to make alone: changing the project's Kibi level, and lowering a requirement's `required_evidence`.
  - **Agent hooks.** An edit of the setting that changes the Kibi level, and an edit or `kb_upsert` call that lowers a requirement's `required_evidence`, are put to the person as far as each host allows:
    - Claude Code and Antigravity show a permission prompt that names the change.
    - Codex, Cursor and ZCode tell the agent to ask the person first, and grant no permission for the call.
    - OpenCode stops the change once per session with that notice, so the agent asks.
    - Vibe, which has no pre-tool hook, tells the agent after the edit or `kb_upsert` to ask the person and undo the change unless they agree. Its post-tool hook now also matches `kb_upsert`.
  - **Signoff.** `kibi signoff` shows the project's Kibi level in the summary and the questions view. The summary lists a change of the level against the base commit, and each changed requirement whose evidence floor is now lower, under "Decisions only you make". The JSON view carries them as `level` and `decisions`.

- 1743450: Reading or searching linked code now shows the requirements of the code in view in every host. When the agent reads a line range, runs a search, or reads files through the shell (`cat`, `sed -n`, `head`, `tail`, `grep -n`, `rg`), the hook adds one compact row per requirement of the symbols in view (id, firmness, title and the symbol that implements it), the focused symbol's requirements first. A shell command that reads several linked files gets rows from each of them. A search gets rows only when its matches fall inside symbols that implement at most 6 requirements, and shows the 3 with the most matching lines; a file-name search (Glob) gets none. A whole-file read of a file with more than 5 requirements names their ids on one line.

  Rows stay small: at most 3 per event (5 for a whole file), at most 10 rows and 2,300 characters per session, and each requirement once per session, counting what Kibi tool results already showed; a firm requirement of the focused symbol is shown once. The one-time search tip is skipped when the first search already shows rows. Codex, ZCode, OpenCode and Vibe, which had no read context before, now add the rows too (ZCode's PreToolUse matcher adds `Read`, `Grep` and `Bash`; Vibe's post_tool hook adds `grep` and `bash`), and Cursor's read snippet after a Read is replaced by the same rows.

  Technical summary: new `kibi-agent-core/read-context` (`readContext`, `hookReadRows`, `resolveReadViews`, `searchToolRead`, `globFilter`) and shell read parsing in `kibi-agent-core/bash-command` (`commandReadViews`, `shellToolReadViews`, `shellToolCommand`); each host hook builds its rows with them.

### Patch Changes

- 71f0537: Agents now get Kibi's change steps where they actually look, and stop asking you about things that are not decisions. The session brief every Kibi surface opens with says when to take each step: record a rule you state in the same turn, without asking, and run the linked tests and `kb_check` with `changed: true` before the final message. `kibi init` now builds the `AGENTS.md` section from those same lines, so agents without a Kibi plugin read the same steps. A rule you state is approved by your own words: `kb_record` no longer asks you to confirm its statement, and the stop reminder skips the signoff view when that is all a session recorded. Run `kibi init` again to refresh the `AGENTS.md` section; `kibi doctor` reports it as outdated until then.

  Technical summary:
  - `kibi-agent-core`: `SESSION_BRIEF_LINES` reworded (record in the same turn, no permission needed; tests and `kb_check` with `changed: true` before the final message); the no-Git variant replaces that step. The firm-edit notices and the signoff stop reminder say a keeps receipt needs no approval from the person and that a rule recorded in their own words needs no signoff view.
  - `kibi-cli`: `agentInstructionsFor` builds the managed `AGENTS.md` section from `sessionBriefFor`, adds whom to ask, firm-code edits, committing and the skill line; `captureFollowUp` no longer lists a statement `signoff` in `approvalsNeeded` (`CaptureApproval.kind` drops `signoff`); `kb_review_firm_edit`'s description says a receipt needs no approval.
  - Skills: `kibi-usage` 3.2.0 (load-trigger description, the ask-only-for-decisions rule, call shapes, `nextActions` sent as returned, tests and changed check before the final message, levels, commit only when committing, new `resources/proof-first.md`); `kibi-decisions` 1.16.0 ("What needs the person, and what does not", level-aware recording, shorter validation list, inline `kb_review_firm_edit` shape); `recording.md` "After kb_record"; `workflows.md` recipes record through `kb_record` and the closeout contract becomes "Finishing a change"; `hook-snippets.md` documents the changed check line and `symbol_semantic_review_needed`.
  - KB: `REQ-kb-upsert-approvals-needed` no longer lists the statement signoff; new `REQ-init-agent-instructions-carry-brief` and `REQ-kibi-skills-ask-only-for-decisions` with scenarios and tests.

- 708d968: Hook notes on every host waste fewer turns on rules that are already recorded.
  - A prompt sentence that only restates a current requirement (every topic word, number and negation already in its title or one sentence of its statement) no longer triggers the rule note or the stop-time capture reminder. A new number, term or negation still reads as a rule.
  - The capture reminder and the rule template say that `kb_record` returns every remaining step and approval at once, and that the approvals go to the person in one question.
  - A busy file's snippet names the requirements it cannot show in full ("Also linked (N more): ...") before it drops them on the tightest budget.

- 8cb077c: Kibi now works in a directory that is not inside a Git repository. Before, `kibi init` there failed with a long diagnostic that led with `KIBI_BRANCH`, and following it left every later command failing again. Now `kibi init` sets up the workspace, and search, query, record, upsert, check and sync work on one knowledge store for the directory, reading every `.kb` file on disk as input.

  Kibi says what is missing instead of failing: `kibi init`, `kibi doctor`, the agent hosts' session start, `kibi status`, `kibi check` and the first MCP result of a session carry a `no_git_repository` advisory that names what is off (the commit gate, Git hooks, impact review and per-branch knowledge) and recommends `git init`, then `kibi init`. The agent instructions and the session brief say to finish each change with `kibi check`. The features that need Git (`kibi check --staged`, `kibi check-generated --staged`, `kibi check-diff`, `kibi hooks install`, `kibi branch ensure` / `migrate`, `kibi gc`, impact review, `kibi signoff`) refuse with the new code `GIT_REQUIRED` and name the Git-free alternative.

  After `git init`, the first Kibi call carries the knowledge over to the new branch (pending-source receipts bind the untracked `.kb` files) and keeps the old store under `.kb/recovery/no-git-adoption/`. A `.git` entry that Git cannot read is still a failure, now coded `GIT_REPOSITORY_UNREADABLE`, so knowledge is never split from the branch it belongs to. The error reference has a "Working without Git" entry, and usage telemetry records whether a workspace has version control (`vcs`, `vcs_reason`), never a path.

  Technical summary: `kibi-agent-core` adds `version-control` (`findRepositoryMarker`, `noGitAdvisory`, `noGitAdoptionNotice`, `NO_GIT_UNAVAILABLE_FEATURES`) and `checkoutSessionNote` / `workspaceTelemetryVcs` in `checkout-hooks`, which every host's session start now uses. The branch resolver attaches the reserved store `kibi-internal/no-git` (refused as a `KIBI_BRANCH` value) when the workspace probe finds no repository. `kibi-cli` adds `vcs/` (workspace probe, source inventory, Git boundary, adoption, advisory) and the `GitRequired` operation error, re-exported through `kibi-runtime`. `NOT_A_GIT_REPO` is replaced by `GIT_REPOSITORY_UNREADABLE`.

- b0168ac: The `kibi://docs` constraints resource no longer says the server sends no telemetry and makes no network requests. It now says what does leave the machine: anonymous usage telemetry (operation names, outcomes and durations, never code, paths, queries or KB content), which `kibi telemetry disable`, `KIBI_TELEMETRY=0` or `DO_NOT_TRACK=1` turns off and which is off in CI and under test runners; git fetches of pinned KB dependencies; and the opt-in `kb_sparql_remote` tool. The `kibi_overview` prompt and the overview resource now list the whole tool set, including `kb_record`, `kb_skills`, `kb_review_firm_edit`, `kb_model` and the planning tools.

  The kibi-opencode README describes the decision hooks the plugin runs on OpenCode v1: stated-rule capture with a `kb_record` template, a one-time stop before an edit of code that implements a firm requirement, and a capture or signoff request when a session goes idle.

- e477332: Kibi's harness plugins now display the Kibi icon consistently across Claude Code, Cursor, Codex, and light- or dark-theme MCP clients. The Claude Code npm package now includes its bundled slash commands (`commands/kibi-signoff.md`), the Codex plugin adds `interface` metadata and starter prompts in `.codex-plugin/plugin.json`, and the VS Code extension now registers the Kibi MCP server through VS Code's `mcpServerDefinitionProviders` API instead of an unsupported static `contributes.mcp` block.

  Technical summary:
  - `kibi-claude`: bundled `assets/logo.png`, added `icon` and `displayName` to `.claude-plugin/plugin.json` (removing the unsupported `icon` field from the `kibi-claude` entry in `.claude-plugin/marketplace.json`), and added `assets` and `commands` to `package.json` `files`.
  - `kibi-codex`: kept `.codex-plugin/plugin.json` (so Codex continues loading `.mcp.json` and `hooks/hooks.json`), bundled `assets/logo.png` and `assets/composer-icon.svg`, and added `interface` presentation metadata (`displayName`, `shortDescription`, `defaultPrompt`, `brandColor`).
  - `kibi-cursor`: bundled `assets/logo.svg`, declared `logo` in `.cursor-plugin/plugin.json`, included `assets` and `LICENSE` in package outputs, and synced `plugins/kibi-cursor`.
  - `kibi-mcp`: removed `theme: "dark"` from `KIBI_ICONS` so MCP clients render the icon on both light and dark backgrounds.
  - `kibi-vscode`: replaced the non-functional static `contributes.mcp.servers` block with `contributes.mcpServerDefinitionProviders` and `vscode.lm.registerMcpServerDefinitionProvider` (workspace-gated on `.kb/manifest.json`, passing `KIBI_MCP_ATTACH_ROOT`, resolving `kibi.mcp.serverPath` → project-local `node_modules/.bin/kibi-mcp` → PATH, and degrading gracefully on older VS Code hosts).
  - `kibi-zcode`, `kibi-vibe`, `kibi-opencode`: added `LICENSE` to package payloads, standardized marketplace `homepage` URLs to `https://looted.github.io/kibi/`, removed the stray nested `packages/opencode/.changeset/` file, and added an icon drift test (`scripts/tests/plugin-icons-drift.test.ts`).

- df6dbfd: Fixes across setup guard rails, `kb_search`, host integrations, coverage/modeling parity, and release gates ahead of 2026.11.6. Staged commit checks now read the Kibi level from the staged snapshot, shell hooks and non-interactive `kibi init --level` protect recorded Kibi levels and `required_evidence` floors consistently across all hosts, `kb_search` respects branch-store freshness, marks close governing matches as candidates, filters low-similarity meaning noise, and renders readable CLI tables, and `kibi-antigravity` / `kibi-vibe` hooks and MCP launchers work reliably in both workspace and user-global installs.

  Technical summary:
  - Setup & levels: `kibi check --staged` reads `kibi.level` from the captured staged/base Git trees and notes level changes; `kibi init --level` refuses to overwrite a different recorded level non-interactively without `--change-level` and warns instead of crashing on malformed `package.json`; `kibi check` prints unknown-level diagnostics in text and JSON, filters verification quality reviews (`coverage_depth_review`, `logical_coverage_review`) at level `remember`; `kibi doctor` reports the Kibi level and marks Git hooks not applicable outside Git; `kibi migrate` previews managed hook refreshes on schema upgrades and refreshes outdated Kibi-managed blocks in `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`; `kibi signoff` compares against merge-base on clean branches; `kibi-runtime` filters `kibi-provable-code` from `kb_skills list` at `remember`; `kibi-mcp` server instructions omit test-run prompts at `remember`; `evidence-floor` guidance asks the person instead of lowering floors; `result-budget` keeps a truncated prefix and `source` hint for oversized single fields; `kibi init` records fixed telemetry error categories on every refusal.
  - Guard rails & hosts: `kibi-agent-core` parses requirement frontmatter with `yaml` (fail-safe on malformed YAML), resolves requirements by frontmatter `id`, handles Codex `apply_patch` multi-hunk edits, guards `kb_delete`/`kb_apply_plan` and shell `kibi init --level` / file writes, bounds regex execution in read-context matching, fixes shell redirection (`2>file`), destructive command detection, and `sed`/`head`/`tail`/`grep` read parsing, and recognizes `mcp_<server>.<tool>` tool names. `kibi-antigravity` returns `allow` (never spurious `ask` or `auto_approve`) as `PreToolUse` pass-through, hardens Windows `run-node.cmd` and `hooks.json` quoting, scopes `kb-tools.ts` `workspaceRoot` injection to Kibi MCP servers, uses `0700` uid-checked temp state dirs, and adds hook-bundle drift checks in CI/publish workflows. `kibi-vibe` supports deferred MCP `roots/list` + `workspaceRoot` attach for user-scope installs, guards `bash` edits and `mcp_kibi.kb_*` / `kb_record` calls, and secures temp launcher logs/state. `kibi-cursor` delivers held rule-capture notes on any next pre-tool call. `kibi-usage` skill (`3.2.1`) documents read/search hook rows across all host mirrors.
  - Search: `kb_search` cross-checks decision corpus cards and seeds against the attached branch store (never naming un-ingested or corpus-superseded requirements as `Governing`, emitting stale metadata when corpus and store diverge), flags close top governing requirements as `ambiguous` with candidate wording (`REQ-kb-search-close-matches-candidates`), applies a `MIN_MEANING_SCORE` floor (`0.22`), restores `kb_query` title-listing `nextActions` on weak/abstained searches, fixes empty-KB notes, renders card lines and digest headers in CLI tables, places `[retired]`/`[superseded]`/`[closed]` beside card IDs while preserving prohibition clauses on truncation, excludes rationale/context sections from governing coverage, seeds folded decisions by parent card coverage, and rejects whitespace-only queries with `VALIDATION_FAILED`.
  - Modeling, coverage, bootstrap & gates: `kb_coverage` preserves caller `limit` when all rows fit within the result budget so CLI and MCP return identical `repairPlanId` and `legacyMigrationPlan.planId`; `kb_model` preserves existing requirement `title`, `status`, `text_ref` and `tags` when targeting an existing `requirementId` (fixing `kb_record(saidBy: "user")` -> `kb_model` -> `kb_upsert` on firm requirements); bootstrap skips `<!-- BEGIN/END kibi-managed -->` blocks in `AGENTS.md`; `ci-proof-reuse.ts` and `proof.yml` resolve `kibi-requirement-proof` from `derived_from` on member-reused trains and fall back to full proof if the report artifact is missing; merge-train treats newline-containing check lists (including single-entry YAML block scalars) as one check per line; `owner-findings` marks unrecorded extracted declarations as `new`; Playwright narrowing regex-escapes bound spec paths; `plugin-search-hints` and `plugin-treesitter` asset verifiers accept `-dev.` stamped prerelease versions; release docs list all post-`version-packages` refresh steps.

- Updated dependencies [71f0537]
- Updated dependencies [6b4bb5d]
- Updated dependencies [708d968]
- Updated dependencies [1a01cfe]
- Updated dependencies [8cb077c]
- Updated dependencies [4f85076]
- Updated dependencies [6cdc2ee]
- Updated dependencies [da54a73]
- Updated dependencies [c1fe951]
- Updated dependencies [15c0170]
- Updated dependencies [bf18c03]
- Updated dependencies [1743450]
- Updated dependencies [df6dbfd]
- Updated dependencies [17bb194]
- Updated dependencies [0851175]
- Updated dependencies [79f5a84]
- Updated dependencies [4cddea5]
- Updated dependencies [a4019b7]
- Updated dependencies [5892438]
  - kibi-agent-core@0.16.0
  - kibi-runtime@2.34.0

## 3.4.0

### Minor Changes

- fb98b63: OpenCode now runs the decision hooks the other hosts run. A message that states a rule is noted, and the note and a fill-in `kb_record` capture template are added to the result of the session's first source edit. An edit of code that implements a firm requirement is stopped once with the notice to ask the person first (the same edit tried again goes through; `KIBI_CONFIRM_FIRM_EDITS=0` turns this off). When a session that changed source and recorded nothing goes idle, the plugin sends the capture request once (or the signoff request after requirement writes). Shell in-place edits count as source edits. These need the OpenCode v1 plugin hooks (`chat.message`, `tool.execute.before`, `session.idle`); the v2 plugin API exposes none of them yet, so under v2 these behaviours are off.

  The managed AGENTS.md section now says to ask before editing code that implements a firm requirement and to record the verdict with `kibi review-firm-edit`, so agents without a Kibi plugin learn it before the commit gate refuses the change.

- 192e238: Every Kibi surface now opens a session with the same short brief: search for the recorded intent before changing behaviour, record the person's decisions with their reason, run `kibi check --staged` before finishing, and treat a request that would make a recorded requirement or decision false as a question for the person rather than a task. Claude Code, Codex, Cursor, OpenCode and ZCode add it at session start; Codex and Cursor sessions, which started silently before, now get it too. The MCP server returns it in its `initialize` instructions and `kb_status` returns it as `sessionBrief`, so an agent on a host without hooks, such as Gemini CLI or any MCP client, reads the same policy. `kibi init` also writes a managed `GEMINI.md` section that imports `AGENTS.md` (`@./AGENTS.md`), because Gemini CLI reads `GEMINI.md` and not `AGENTS.md` by default.

  Migration: none needed. Run `kibi init` again to add the `GEMINI.md` import to an existing repository; a `GEMINI.md` that already imports `AGENTS.md`, or that is a link to it, is left as it is. Turning off the `agentInstructions` setup choice skips it like the other instruction files.

  Technical summary: `kibi-agent-core/session-brief` exports `SESSION_BRIEF`, `SESSION_BRIEF_LINES` and `sessionBriefWith(hostLines)`, which puts host lines (tool prefixes, skill names, missing-hook notes) after the brief. The Claude Code session-start context is rebuilt on it and shrinks from 1,180 to 830 characters (for one linked file). OpenCode adds the brief to the system prompt when the repository root is an active Kibi workspace (`root_active` or `hybrid_root_plus_vendored`). The MCP `SERVER_INSTRUCTIONS` and the `kb_status` output schema gain the brief; the contract fixtures are regenerated. `writeAgentInstructions` reports a `gemini` outcome next to `agents` and `claude`.

- bf3c060: An agent looking for prior intent now gets what a requirement says and why it exists in the first answer, and the edit hook shows the recorded reason before code that implements a requirement is changed. `kb_search` answers are smaller by default: graph paths and per-fact `kb_query` calls now come only with `fields: "full"`.
  - Each `kb_search` `answer.governing[]` entry carries `statement` (its `semantic_text`, else the statement its body derives, at most 300 characters). A reason taken from the requirement itself carries `said: { by, on }`: the approver from `origin.approved_by`, else the origin's kind (`human`, `agent` or `import`), and the date the origin was recorded. A migration origin names neither.
  - Breaking: without `fields: "full"`, `results[].evidence` no longer has `graphPaths`, and answer facts (governing and ungoverned) no longer carry `ask`. `moreFacts.ask`, `abstained` and `ambiguous` are unchanged. To get the old shape, pass `fields: "full"`, which also reloads complete entity bodies.
  - The shared edit snippet (Claude Code, Codex, Cursor, ZCode, and OpenCode's edit bullet) adds one `Why:` line for the lead requirement: its reason, where it was recorded, and who and when from its origin, or `Why: no reason is recorded.` The line appears once per file per session with the rest of the first edit snippet. A snippet over its 1,200-character budget now lists fewer requirements, fewer claims and a shorter reason before anything is cut, so the Why line and the follow-up calls stay in it.
  - Entity summaries in `kibi-agent-core` read up to 64 KiB of a requirement document (8 KiB for other entities) and carry `why`.
  - A requirement's reason, in the search answer and on the Why line, now comes from its `rationale` field, then its Why, Rationale or Context section, then its "Why this changed" section (then, in the search answer, a linked ADR). A line or list item that only notes a split or supersede ("Split from REQ-…", "Superseded by …") is skipped, so the reason is no longer a note about where the text came from.

### Patch Changes

- 7db492d: `kibi check --changed` and `kb_check` with `changed: true` give the pre-commit hook's verdict on every current change before anything is staged, and every finding now says what it stops. The check the hooks used to recommend after an edit looked only at the edit's impact: on a test project it returned no violations for a new function no requirement owned, and `kibi check --staged` then refused the commit of the same diff. The new mode refused it in 35 seconds with the real index untouched.
  - `kibi check --changed [paths...]` runs the `--staged` gate over a scratch copy of the index with the working tree added (only the named paths and `.kb` when paths are given). The real index is never written and the scratch file is removed.
  - `kb_check` `changed: true` (with optional `sourceFiles`) runs it in a child process and returns `commitAllowed` and the gate's findings.
  - Every finding carries `blocks`: `"commit"`, `"merge"` or `"none"`. The full check tags its violations `merge`; the staged and changed gates tag theirs `commit`; advice is `none`.
  - The post-edit and Stop messages of the Claude Code, Codex, Cursor, OpenCode and ZCode plugins recommend `kb_check` with `changed: true`, and a changed check counts as the impact check they ask for.
  - The staged gate no longer saves its temporary store after every write batch and evaluates the evidence floor only for the requirements the commit touches. A one-function change on a test project with 8,457 entities went from 7m17s to 48s with the same verdict.

- 9e09a88: A requirement written through the CLI (`kibi record`, or `kibi upsert` of a requirement) now raises the end-of-session signoff reminder on every host, as one written through `kb_record` or `kb_upsert` already did.
- 0fef7b0: The pre-edit firm-requirement question no longer depends on `.kb/symbol-coordinates.yaml` being present and current. That file is a local cache, missing in a fresh clone and stale once a file changes after the last sync, and without it an edit of firm code got no question or notice on any host. A symbol whose coordinates are missing, run past the end of the file, or no longer name it near its first line now counts as touched by any edit of its file, as do file-level records, so the hooks ask (Claude Code) or tell the agent to ask (Codex, Cursor, ZCode, OpenCode).
- d5b01c4: Host hook fixes:
  - Cursor stays quiet in a workspace that never adopted Kibi: no session-start advisory, no `.kb/` warning, no state written. A window opened on a subdirectory of a Kibi project now belongs to it.
  - Cursor counts in-place shell edits (`sed -i`, `>`, `tee`) as source edits, and the stated-rule note and capture template follow such an edit.
  - Shell edits run through `bash -c "..."` (string or argv form) are counted on every host.
  - Codex keeps edited paths workspace-relative, so the `kb_check` the hook suggests clears its Stop reminder after an edit by absolute path.
  - OpenCode counts a rule recorded through the CLI (`kibi record`, `kibi upsert`) or through a Kibi MCP server under any server key, so it no longer asks to record a decision that was recorded.
  - Rule detection no longer reads bug reports ("the bug where users have to click twice"), pasted errors, hindsight ("we should never have shipped this"), indirect questions and single-quoted phrases as a rule.
  - `kb_record` and requirement `kb_upsert` spell out the steps left before `kb_check` passes in the text result, for hosts that show the model only text (Cursor, Gemini CLI).
  - The kibi-usage skill says how to read its resources (`resources/<name>`), and the managed AGENTS.md section points a stated rule at `kb_record`.

- c180e2d: A rule someone states is now recorded with one small call: `kb_record` (CLI `kibi record --input -`) takes the rule, why it exists, who said it, their words and the code that implements it, and answers with whether a commit would pass. The agent no longer has to read the full `kb_upsert` schema and assemble a requirement payload by hand for a first write: on a test rule the call is 238 characters against a 1,608-character tool definition, where the same write through `kb_upsert` was a 436-character payload against a 10,511-character one.
  - `kb_record` inputs: `statement`, `why`, `saidBy` (`user`, `maintainer` or `agent`), optional `quote`, `code` (`[{file, symbol}]`), optional `test` and `dryRun`.
  - It builds exactly one `kb_upsert` payload (a new open requirement, `firm` with a human origin and the quote as `origin.ref` when a person stated it, `default` with an agent origin when the agent chose it; the code as `implementedBy`; a test as `verified_by` and `coveredBy`) and runs it through `kb_upsert` unchanged: the same schema, advisor, firmness, approval and write path. It never sets `origin.approved_by`.
  - It then runs `kb_check` with `changed: true` for the files the code names and returns that verdict (`commitAllowed`, each finding with `blocks`) and the remaining steps as `nextActions`. The result equals `kb_upsert` of the returned payload followed by that check.
  - `dryRun: true` returns the payload and `kb_upsert`'s dry run and writes nothing.
  - Facts, relationships, proof contracts, updates and other modeling stay on `kb_upsert`; `kb_record` refuses those fields and says so.
  - `kb_record` is an MCP tool in every profile, including `core`. The `kb_upsert` description is shorter and points first writes at `kb_record`.
  - Advertised MCP schemas are smaller, so the new tool costs less than it saves: every choice among strings is written as `enum` instead of `anyOf` of `const`, and `kb_check` advertises `rules` as plain strings (an unknown rule name is still refused, with the allowed names). The six-tool list's model-facing size went from 26,420 characters to 21,320 with kb_record added (an empty knowledge base: 28,610), and every input is validated exactly as before.
  - The capture template the plugins show when a person states a rule (Claude Code, Codex, Cursor, OpenCode, ZCode, and the no-harness session brief) is now a `kb_record` call, and the `kibi-usage` and `kibi-decisions` skills record a new rule with `kb_record`. Every plugin counts a `kb_record` call, MCP or CLI, as the requirement write it asks for, and a `kb_record` dry run as a preview.

  Migration: nothing to change. Existing `kb_upsert` calls behave as before. Hosts that pin a tool list by name need to add `kb_record` to it.

- 6ee3801: No user-visible change. Unused internal helpers that no command, tool or hook called any more are removed, with the tests that only exercised them.

  Removed: `copySyncCache`, `extractFromRelationshipShards`, `flattenRelationships`, `termVariables`, `manifestRelationships`, `assertRuleSchemaArity`, `getInvalidTypeError`, `buildQuerySummaryText`, `getKbEvidencePaths`, `getVolatileArtifactPatterns`, the deprecated `resolveDefaultBranch`, `readKbManifestOrDefault` and `DEFAULT_SYMBOLS_PATH` in `kibi-cli`; the deprecated `loadEnvFile` and `getEnvFileName` in `kibi-mcp`; `pushEventHintIfKind` in `kibi-opencode`. None of them is part of a package's public exports.

- 9e09a88: The edit hooks locate an edit sent with `replace_all` (`replaceAll`) at every place it changes, not only its first match, so a firm symbol touched only by a later match is asked about and shown.
- 3ff13d0: The prompt-time rule note no longer misses rules about errors or rules stated next to a bug report. A line counts as pasted tool output only in the shape tools print (`TypeError: ...`, `Error: ...`, `java.lang.IllegalStateException: ...`, `WARNING [x] ...`, `at fn (file.ts:3:7)`), so "Error messages must never include the stack trace", "ValidationError must always carry the field name" and "At login (and signup) users must accept the terms" are read as rules again. A bug report's frame applies only to its own clause ("Fix the bug where guests can post; from now on only admins are allowed" states a rule), "I must approve each release" is a rule while "I have to leave soon" is not, and a single-quoted clause that states a rule ("Our policy is 'API keys must never be logged'") is kept.
- bc2df1d: The edit hooks recognize more shell edits of a file: a `cd` inside a quoted `bash -c` script, subshells and `{ ...; }` groups, `if`/`then` and loop bodies, the `time`, `timeout <duration>`, `xargs` and `!` prefixes, and the `>|`, `&>` and `&>>` redirections.
- 0d48b7f: A shell call that writes firm code in place (`sed -i`, `perl -i`, `>`, `tee`) now gets the firm-requirement notice before it runs on Codex, Cursor, ZCode and OpenCode, as an edit of those files does, read as a whole-file write. Only Claude Code asked before.
- 98c748b: The `Why:` line of the hooks' edit note now names the requirement its reason belongs to (`Why: ... (REQ-x rationale)`, or `Why: no reason is recorded for REQ-x.`). The line used to follow the whole list of requirements, so it read as the last one's reason. A recorded reason of "Reason not stated", which `why` writes when the person gave none, is no longer shown as a reason with an author and date; the note says no reason is recorded, as `kb_search` already did. When a file's code implements both a requirement and the closed requirement it supersedes, the note lists the current one first and marks the other `(closed, superseded by REQ-y)`.
- Updated dependencies [42d3197]
- Updated dependencies [69b636f]
- Updated dependencies [7db492d]
- Updated dependencies [d810927]
- Updated dependencies [9e09a88]
- Updated dependencies [e4ed60a]
- Updated dependencies [ff0e920]
- Updated dependencies [988bca9]
- Updated dependencies [b23a13a]
- Updated dependencies [2c2b2f6]
- Updated dependencies [da9818c]
- Updated dependencies [4e808b8]
- Updated dependencies [8386b5c]
- Updated dependencies [0fef7b0]
- Updated dependencies [ca23e5f]
- Updated dependencies [6ef8bd9]
- Updated dependencies [d5b01c4]
- Updated dependencies [c180e2d]
- Updated dependencies [95c1d4b]
- Updated dependencies [ccda902]
- Updated dependencies [03b7db4]
- Updated dependencies [34a1be8]
- Updated dependencies [fb98b63]
- Updated dependencies [2725748]
- Updated dependencies [1ca560b]
- Updated dependencies [9e09a88]
- Updated dependencies [0f2ab5b]
- Updated dependencies [5c0f71b]
- Updated dependencies [3ff13d0]
- Updated dependencies [f9e92c5]
- Updated dependencies [be9cc7c]
- Updated dependencies [192e238]
- Updated dependencies [bc2df1d]
- Updated dependencies [2be11a1]
- Updated dependencies [c71f2da]
- Updated dependencies [2b370fe]
- Updated dependencies [9836469]
- Updated dependencies [da2a7d9]
- Updated dependencies [c9b4b90]
- Updated dependencies [9873d16]
- Updated dependencies [0c1c6fb]
- Updated dependencies [1d99b47]
- Updated dependencies [7a33a36]
- Updated dependencies [bf3c060]
- Updated dependencies [98c748b]
- Updated dependencies [9836469]
- Updated dependencies [cd1a115]
  - kibi-agent-core@0.15.0
  - kibi-runtime@2.33.0

## 3.3.1

### Patch Changes

- 00bcda4: The OpenCode plugin decides once per edit whether the edited file is source code, so the smart-enforcement events for one edit can no longer disagree about it. Behaviour is otherwise unchanged.
- Updated dependencies [2b978c6]
- Updated dependencies [69652cc]
- Updated dependencies [d03f778]
- Updated dependencies [f180c7e]
- Updated dependencies [6aa2db2]
- Updated dependencies [37de7f9]
- Updated dependencies [9d5aac1]
- Updated dependencies [a32763c]
  - kibi-runtime@2.32.0
  - kibi-agent-core@0.14.0

## 3.3.0

### Minor Changes

- 0087d57: Kibi no longer reads `// implements REQ-...` comments in source code as traceability links. The symbol manifest (`.kb/symbols.yaml`) is now the only record of which requirements a symbol implements, so a comment can no longer pass `kibi check --staged` on its own, and a stale comment can no longer hide that the manifest links a symbol to something else. `kibi migrate` lists the comments left in your repository so you can move each link that still holds into the manifest and delete the comment.
  - `kibi check --staged` takes a changed symbol's requirement links only from the manifest. Before, a leading `implements` comment replaced the manifest links of that symbol for the staged gate. The failure message no longer suggests writing a comment.
  - The ts-morph and tree-sitter extractors no longer collect comment text. `SourceSymbolAnalysis.directiveText` in `kibi-plugin-sdk` is deprecated and ignored by every host; extractors that still send it keep validating.
  - OpenCode's risk classifier counts a code file as traced when a manifest symbol of that file has an `implements` link, not when the file contains an `implements` comment. Cursor's post-edit guidance, the bundled skills, `AGENTS.md`-style guidance and the docs no longer recommend comments.
  - `kibi migrate` adds one `review_inline_implements_comment` review action that lists each comment's file, line, the ids it names and `manifestLinked` (ids a manifest symbol of the same file already implements). It never edits source code.

  ## Migration

  This is a hard change: a commit that touches a symbol whose only requirement link was a comment now fails `kibi check --staged` with "fewer than 1 requirement link(s)".
  1. Run `kibi migrate` (or `kibi migrate --format json`) and open the `review_inline_implements_comment` action.
  2. For each listed comment whose `manifestLinked` does not cover every id it names, and whose code still implements that requirement, add the link with `kb_upsert` (CLI: `kibi upsert --input -`): the symbol's `title`, `sourceFile` and `implements -> REQ-...`.
  3. Delete the comments. They have no effect any more.

### Patch Changes

- Updated dependencies [3e0e613]
- Updated dependencies [0087d57]
- Updated dependencies [30d56b9]
- Updated dependencies [8263dea]
- Updated dependencies [3c6809e]
- Updated dependencies [0a490cd]
- Updated dependencies [51a228e]
- Updated dependencies [c6d1600]
- Updated dependencies [2b7ede7]
- Updated dependencies [df02251]
- Updated dependencies [6411b83]
  - kibi-agent-core@0.13.0
  - kibi-runtime@2.31.0

## 3.2.0

### Minor Changes

- dd11641: A fresh clone of a Kibi repository now uses Kibi without anyone running `kibi init` in it. Before, a clone had the knowledge but no git hooks, an empty branch store (so queries answered nothing) and, without a per-user plugin, nothing telling an agent the knowledge base existed, so agents in new clones and cloud sessions ignored it. Now `kibi init` writes a Kibi section into `AGENTS.md` (imported from `CLAUDE.md`), adds a `package.json` `prepare` step that installs the hooks on every dependency install, and the first query, check or write in a clone compiles the branch store itself. Re-run `kibi init` in an existing repository to get the `AGENTS.md` section and the `prepare` step; `kibi doctor` reports them as missing until then.
  - New setup choices `autoSync`, `prepareHooks`, `agentInstructions` (on by default) and `ciGate` (off), recorded on the first `kibi init` in `package.json` `kibi.setup`, or `.kb/setup.json` without a root `package.json`. `kibi init` takes `--[no-]auto-sync`, `--[no-]prepare-hooks`, `--[no-]agent-instructions` and `--[no-]ci-gate`, and the `kibi-bootstrap` skill (3.20.0) asks about them once.
  - Auto-sync: CLI routes, `kibi check` and MCP tools that find this branch's store never compiled compile it first, with a compile that writes nothing Git tracks (no symbol-manifest layout rewrite, no adoption receipt), progress on stderr only, and a fallback to the previous `branch_store_not_compiled` answer when it fails. `kb_status` stays read-only and `kb_apply_plan` never pre-empts a plan. `KIBI_AUTO_SYNC=0` turns it off for one environment.
  - New `kibi hooks install [--quiet]`. The `prepare` step is a Node one-liner that does nothing when `kibi-cli` is not installed (for example `npm ci --omit=dev`), in CI or outside a Git work tree, works under Windows `cmd.exe`, and is not added when a hook manager owns the hooks or there is no root `package.json`. `kibi-cli` exports `./bin/kibi` for it.
  - `AGENTS.md` and `CLAUDE.md` get a marker-delimited section; text outside it is never changed, a link between the two files is written once, and a symlink that leaves the repository is not written through.
  - `kibi init --ci-gate` adds `.github/workflows/kibi-check.yml`, which runs `kibi check` on pull requests (template in `docs/examples/github/kibi-check.yml`).
  - `kibi doctor` has a "Fresh-clone setup" check against the recorded choices, and its missing-hooks remediation is now `kibi hooks install`.
  - The Claude Code, Codex, Cursor, ZCode and OpenCode plugins tell the agent at session start when Kibi's hooks are not installed in the checkout (not where a hook manager or `core.hooksPath` owns them). The check lives in `kibi-agent-core/checkout-hooks`.

### Patch Changes

- b6ac04c: Fix several edge cases in the OpenCode plugin's file analysis. Python files with Windows (CRLF) line endings and `#` comments no longer hang the comment analysis, and CRLF `symbols.yaml` manifests are now read. A one-line Python docstring (`"""Summary."""`) no longer swallows the code after it, a string after a class or function body is no longer taken for the module docstring, and indented `/** ... */` comments lose their opening marker. Knowledge-file detection now matches only the canonical `.kb` paths (for example, `.kb/requirementsX.md` is no longer treated as a requirement document), and TEST document tags are read only from the `tags:` list itself. Unreachable branches in the sync scheduler, checkpoint runner and smart-enforcement handlers were removed without changing behavior. A sync check killed by a signal is now reported as failed instead of passed, and the degraded warning for requirement edits logs the posture as a flat field. In the plugin, event paths written as `./src/a.ts` now get the same file-operation reminders as `src/a.ts`, and guidance for a focus file that had no edit event is now cached under the file's real kind, so a later edit of that file finds it.
- 029f99b: Telemetry now shows where agents struggle, using fixed signals only. A refused payload names the rule it broke (a JSON Schema keyword or a Kibi check such as `inventory_missing`) and the Kibi schema field (an unknown field name is sent as `other`); an upsert reports whether it was a dry run, a bucketed relationship count and its attempt on the same entity; a search reports a bucketed result count, whether it abstained or showed hints, and whether it repeated a search from the last two minutes; events say whether a Kibi skill was loaded in the workspace in the last 30 minutes, which every host's hooks now detect; and a Kibi fault carries its top stack frame inside Kibi's own packages with a fingerprint, never a path, line or message. Retries, repeated searches and skill loads are matched from one-way hashes kept next to the local queue. A kb_validate_upsert or dry-run refusal also returns `rejection` with its code and issues. The Claude Code plugin's PreToolUse hook now also runs for the Skill tool.
- Updated dependencies [ad02757]
- Updated dependencies [9684b7c]
- Updated dependencies [dd11641]
- Updated dependencies [2924762]
- Updated dependencies [029f99b]
- Updated dependencies [03d2308]
  - kibi-agent-core@0.12.0
  - kibi-runtime@2.30.0

## 3.1.4

### Patch Changes

- 8e6f606: New bundled skill `kibi-provable-code` for writing code that implements a requirement.

  It teaches general design practices that make code easier to review, test and replace and that also let Kibi prove claims exactly: state each decision once as data, name dependencies and configuration keys literally, read configuration at one boundary, keep deciders pure with effects at the edge, make states and transitions explicit, name failures, and declare routes, middleware and schemas in one place. It draws the line between a good refactor and a change made only for the tool (no duplicated constants, unrolled loops or dropped proof files), says when dynamic code is the design (plugins, serialization, registries, dependency injection) and how to fence it, and treats generated and vendored code as a boundary: mark it, change the generator input instead of the output, prove claims over the input and the hand-written wrapper, and cover the output with tests. It also says what to do when a source read is refused for a computed name, dynamic import, reflection or eval.

  `kibi-usage` and the OpenCode guidance point to the new skill.

- Updated dependencies [f718e79]
- Updated dependencies [1ab386d]
- Updated dependencies [8e6f606]
- Updated dependencies [4187218]
- Updated dependencies [8a7f08d]
  - kibi-agent-core@0.11.2
  - kibi-runtime@2.29.0

## 3.1.3

### Patch Changes

- The README explains how to load the version installed in the project from `.opencode/plugins/kibi.js` (a `plugin` array entry always installs from npm), and its version-lock example no longer pins an old release.

- Edit snippets say what the lead requirement must keep true as the claims its facts model, in words with their operator and members (for example "REQ-GREET must keep true: The greet function must not call console.log."), or as the requirement's own statement, instead of listing internal fact IDs and subject keys. A requirement title that an older Kibi cut at a dot inside a name is shown whole.

- f9ec786: Usage telemetry events now carry a `channel`: `release` for an installed Kibi package, `source` when Kibi runs from a checkout of its own repository, or the value of `KIBI_TELEMETRY_CHANNEL` when a harness sets one (for example `agent-test`). Development and test runs can then be filtered out of real usage. Nothing else about what is sent changes.
- Updated dependencies [048d1c9]
- Updated dependencies [4b4e7cb]
- Updated dependencies [79c86a7]
- Updated dependencies [f9ec786]
- Updated dependencies [f53950a]
  - kibi-runtime@2.28.0
  - kibi-agent-core@0.11.1

## 3.1.2

### Patch Changes

- 3736a5d: File-context guidance is shown once per path in a session again. A second edit of the same file repeated the "Edited source file detected" reminder on every prompt, because the word budget kept only the reminder's first line and the plugin did not recognise the shortened reminder as shown.
- 43d4366: Usage telemetry data is cleaner and more complete. Telemetry is now off when the home directory lies inside the temp directory, as eval, packaging and end-to-end harnesses set it, so each harness run no longer counts as a new install; Kibi's own eval and packed-test sandboxes also set `KIBI_TELEMETRY=0`. Events now name the host agent from `CLAUDECODE`, `CURSOR_AGENT`, `CODEX_SANDBOX`, `GEMINI_CLI`, `OPENCODE`, `AI_AGENT` or the MCP client name, carry a hashed host session id in every host, and say whether they come from a hosted cloud workspace. Failed CLI commands and MCP tool results now carry a fixed error category: the result's error code (for example `upsert_dry_run_invalid`), the failing `kibi doctor` checks, or the `kibi migrate` approval problem. `kibi migrate --apply-safe` now prints the current plan hash when the approved hash is missing or out of date.

  Hooks in Claude Code, Codex, Cursor, ZCode and OpenCode now all send the anonymous `kibi_hook` event (before, only Claude Code did, and only in diagnostic mode for the others), and each hook remembers, as hashes in `telemetry-sessions.json`, which host session last ran in the workspace. CLI and MCP events take the session id from `KIBI_SESSION_ID`, `CLAUDE_CODE_SESSION_ID` or `CODEX_THREAD_ID` when the host exposes one, and otherwise from that workspace marker (at most 30 minutes old), so events from Cursor and OpenCode sessions, which expose no session variable, can be grouped too. Every host's hook also sends the queue when it is due, and right away at the end of a turn.

- Updated dependencies [ce41f02]
- Updated dependencies [43d4366]
  - kibi-runtime@2.27.1
  - kibi-agent-core@0.11.0

## 3.1.1

### Patch Changes

- Updated dependencies [d89c1d2]
- Updated dependencies [0b82de0]
- Updated dependencies [a4f7f6b]
- Updated dependencies [8aea1b0]
- Updated dependencies [f3150b5]
  - kibi-agent-core@0.10.0
  - kibi-runtime@2.26.0

## 3.1.0

### Minor Changes

- 7a3edce: Signoff is now one readable view instead of loose chat text. `kibi signoff` lists the requirements a change adds, rewrites, retires or affects, each quoted with its firmness, origin, scenarios and proof state, and `kibi signoff --questions` numbers the decisions waiting for you next to the recorded rule each one would change or conflict with. The output is a fenced Markdown block for the agent's reply, a self-contained HTML page (`--format html --open`) or JSON, and every run keeps the latest view in `.kb/briefs/signoff/`.

  Claude Code renders the block as Markdown through a new `MessageDisplay` hook (`KIBI_SIGNOFF_DISPLAY=0` turns it off), OpenCode 2 draws it as a framed card with a `/kibi-signoff` command and a toast, and VS Code offers a **Kibi: Show Requirements Signoff** panel that refreshes as the agent updates it. The `kibi-decisions` and `kibi-commit-review` skills now tell agents when to run it.

### Patch Changes

- 5e3541e: Two new bundled skills cover the moments where agents most often went wrong with Kibi.
  - `kibi-decisions` loads when a person states a rule ("must", "never", "from now on"), when a hook asks before an edit to code that implements a firm requirement, when the session ends without recording what changed, or when a request conflicts with a recorded rule. It shows how to read a requirement's firmness and origin, record a person's rule as firm with a reference to their words, supersede a rule with a "Why this changed" section, work through `kb_compile_intent` review candidates, and ask before overriding a firm rule.
  - `kibi-commit-review` loads when `kibi check --staged` or the pre-commit hook blocks a commit, or when preparing a commit or pull-request impact review. It explains the per-file `Detail:` lines, how to add the missing symbols and refresh coordinates, which Kibi files to stage, how to prepare an impact-review record with `kb_prepare_impact_review`, and how merge commits and migration renames are judged.

  `kibi-usage` now points to these skills instead of repeating their detail, and the OpenCode guidance routes rule and commit questions to them.

- 180196c: The requirements signoff view now reads well on every host, not only in the hosts that draw Kibi's fenced block.
  - `kibi signoff` prints plain Markdown by default (`--format chat`): headings, quoted statements and lists that render in any chat window, and in messaging tools for agents whose replies go through one (cloud and project sessions). The path of the self-contained page `.kb/briefs/signoff/latest.html` goes to stderr, so an agent can attach or publish it next to the message. `--format md` keeps the fenced block for the OpenCode terminal card, and `KIBI_SIGNOFF_FORMAT` sets the default per host.
  - After a session writes a requirement, the Claude Code, Codex, Cursor and ZCode stop hooks ask once for the signoff view before the work is reported done, unless `kibi signoff` already ran since. A requirement the agent wrote is put to the person through the view, not retold in the agent's words.
  - `/kibi-signoff` is a new command in Claude Code, Cursor and ZCode.
  - The `kibi-decisions` and `kibi-commit-review` skills (1.2.0) say how to show the view on each host, and `kibi-usage` (2.22.0) points to `kibi signoff` when it says to leave `approved_by` to the person. The OpenCode guidance asks for `--format md` so the terminal card still renders.
  - The Claude Code plugin README shows the `.claude/settings.json` snippet that loads the plugin in cloud sessions.

- Updated dependencies [5e3541e]
- Updated dependencies [140a61c]
- Updated dependencies [7a3edce]
- Updated dependencies [180196c]
- Updated dependencies [3b43238]
- Updated dependencies [8493b53]
- Updated dependencies [98254ef]
- Updated dependencies [0a9c431]
- Updated dependencies [06fb484]
- Updated dependencies [3162508]
- Updated dependencies [668c332]
  - kibi-runtime@2.19.0
  - kibi-agent-core@0.9.0

## 3.0.0

### Major Changes

- 54282f2: kibi-opencode now loads on OpenCode v2 as well as OpenCode v1. Before this change, OpenCode v2 refused the plugin with "Plugin must export a default definition with an id and an effect or setup function." (#509).
  - The package default export is now a plugin definition object `{ id: "kibi-opencode", server, setup }`. OpenCode v1 (>= 1.4) calls `server` with the legacy input. OpenCode v2 calls `setup` with its domain `Context`. OpenCode v1 releases older than 1.4 expect a function default export and no longer load the plugin; upgrade OpenCode to 1.4 or later.
  - The v2 bridge rebuilds the legacy input from `ctx.location` and registers the existing hooks on v2 domains. System guidance goes through `session.hook("context")`. Tool telemetry and file lifecycle events go through `tool.hook("execute.after")`, with `file.*` events derived from `edit`, `write`, and `patch` calls (a `write` that creates a file reports `file.created`, and a patch move reports the source as deleted and the destination as created). On OpenCode v2.0.32 the public event bus does not report workspace file changes (bash `rm`/`mv`, `git checkout`, an external editor), so those do not schedule a sync; use `kibi sync` or the git hooks from `kibi init`. The `/kibi-bootstrap` command goes through `command.transform`, and text typed after the command is appended to its prompt the way OpenCode expands template commands.
  - On OpenCode v2 an error thrown inside a Kibi hook is reported through the operational error log (`[kibi-opencode] OpenCode v2 <hook> hook failed`) instead of failing the model request or tool call that triggered it.
  - KB freshness evidence now recognizes Kibi MCP tools under the host's server-prefixed names (for example `kibi_kb_upsert`), on OpenCode v1 and v2.
  - If a v2 domain fails to register (or a registration fails to dispose), the plugin now reports it through its operational error log (`[kibi-opencode] OpenCode v2 <domain> registration failed`) instead of failing silently. The other domains keep working.
  - The no-op `chat.params` hook is dropped on v2. OpenCode v2 offers plugins no toast or `client.app.log` transport, so on v2 the plugin falls back to its local logger and shows no toasts.
  - The TUI entry (`kibi-opencode/tui`) now also exports `setup`, so the OpenCode v2 TUI no longer rejects it with "Invalid V2 TUI plugin module". OpenCode v1 keeps using `tui`.
  - The package now ships root `index.js` and `tui.js` shims that re-export `dist/index.js` and `dist/tui.js`. A directory install does not read `package.json` exports, so without `tui.js` the TUI entry is dropped.
  - Breaking for direct importers: `import plugin from "kibi-opencode"` no longer returns a callable function. Call `plugin.server(input)` instead. The package root still exports no functions, because legacy OpenCode loaders invoke every function export.

## 2.5.5

### Patch Changes

- 88f2303: Routine dependency refreshes: the Kibi CLI picks up a patch release of its YAML parser, the MCP server a newer zod validation library, and the OpenCode plugin a newer OpenCode plugin SDK and TUI toolkit. No behavior change is intended.

  Bumps `yaml` to ^2.9.1 (kibi-cli), `zod` to ^4.6.7 (kibi-mcp), and `@opencode-ai/plugin` to ^1.19.0 with `@opentui/core` and `@opentui/solid` to ^0.6.3 (kibi-opencode); the OpenCode TUI bundle still builds and its tests pass against the new toolkit.

- Updated dependencies [25d537e]
- Updated dependencies [63e0e1f]
  - kibi-runtime@2.18.1

## 2.5.4

### Patch Changes

- Updated dependencies [2057e51]
- Updated dependencies [00d2871]
- Updated dependencies [69c9ea7]
  - kibi-runtime@2.16.4
  - kibi-agent-core@0.8.0

## 2.5.3

### Patch Changes

- Updated dependencies [b9ec91d]
- Updated dependencies [d332f57]
  - kibi-agent-core@0.7.0
  - kibi-runtime@2.16.3

## 2.5.2

### Patch Changes

- Updated dependencies [445ced0]
- Updated dependencies [d960810]
  - kibi-runtime@2.16.2
  - kibi-agent-core@0.6.0

## 2.5.1

### Patch Changes

- cd4723e: Rules a person wrote or imported are no longer treated as an agent's own default choice when they carry no `firmness`. A requirement or ADR without `firmness` now reads as `firm` unless an agent wrote it, so an agent asks before replacing it, and bootstrap records the rules it imports from your documents as firm with a reference to the passage. The usage skill now treats any request that conflicts with a recorded rule as a question: the agent names the rule and asks, whatever the rule's firmness, and changes it only when the person says so. Run `kibi migrate --yes` to move a KB to schema 10; existing supersedes are acknowledged and no source file is rewritten.
  - `effectiveFirmness` takes the entity's origin: an absent value is `default` for `origin.kind: agent` and `firm` otherwise (human, import, migration or no origin). `kb_query` rows and `kb_search` answers show the derived value.
  - Hook snippets label a current firm decision `[firm: ask before changing]` (was `[firm]`) and no longer label retired decisions. The Claude Code and ZCode session-start context adds one sentence: a request that conflicts with a recorded requirement or ADR is a question, so the agent names the rule and asks before changing the code or the rule.
  - `decision-firm-superseded` applies to origin-derived firm targets; `decision-firm-unreferenced` still applies only to an explicit `firmness: firm`.
  - KB schema 10: the `firmness-from-origin-v10` step and the automatic `firm_supersede_acknowledge` plan action record pre-existing supersedes of such decisions in `.kb/manifest.json` `firmSupersedeAcknowledged` (`FROM -> TO`); only listed edges are exempt, and never an explicitly firm target.
  - Bootstrap intent-claim and normative-markdown requirement steps write `origin: {kind: import, ref}` and `firmness: firm`.
  - Skills: `kibi-usage` 2.17.0 (conflicting request means ask; firmness from origin; write firmness explicitly), `kibi-bootstrap` 3.13.0 (imported rules are firm imports, including hand-authored follow-ups).

- Updated dependencies [cd4723e]
- Updated dependencies [f14031f]
  - kibi-agent-core@0.5.0
  - kibi-runtime@2.16.0

## 2.5.0

### Minor Changes

- 5ad4319: Requirements and ADRs can now say how firmly they were decided, so a later agent knows whether it may change a decision on evidence or must ask a human first. Mark a rule a person stated `firmness: firm` (it must cite their words in `origin.ref`, or `approval_ref` on a requirement), a guess `firmness: exploratory`, and leave the rest unset (`default`). `kibi check` now blocks a firm decision without that reference (Kibi checks that it is present, not that it is genuine), a decision that is not firm superseding a firm one, and a current requirement or ADR that supersedes another without a `## Why this changed` section naming the evidence. `kb_search` and `kb_query` show the firmness of each decision; the editor hooks label firm and exploratory ones.

  Migration: this is a hard rollout with KB schema 9. Run `kibi migrate --yes` once; it records every supersede edge that predates the rule in the manifest (`supersedesReasonAcknowledged`, as `FROM -> TO`), so those do not block, and an advisory `supersedes-reason-acknowledged` diagnostic counts them. No source file is rewritten and no reason is invented. New supersedes must explain themselves, including a new one on an acknowledged decision.

  Technical summary: new optional `firmness` property (`firm` | `default` | `exploratory`) on `req` and `adr` in the JSON schema, the `kb_upsert` input schema, the markdown extractor and the Prolog entity schema; the schema rejects it on other types. `kb_upsert` judges firmness as it will be written: an update that omits `firmness` keeps the stored value (also in the compiled store), and a write that leaves a decision firm without a reference is rejected. `decision-firm-superseded` checks every superseder, retired ones included, so a chain cannot launder a firm decision; shard edges from deleted entities are ignored. New rules `decision-firm-unreferenced`, `decision-firm-superseded` and `supersedes-reason-missing` (canonical, blocking) and `supersedes-reason-acknowledged` (info) read authored requirements, ADRs, front-matter `supersedes` links and relationship shards, so they agree before a sync. `LATEST_KB_SCHEMA_VERSION` is 9; the `decision-firmness-v9` migration step and the `supersedes-reason-acknowledge` fragment action write only `.kb/manifest.json`. Search answer rows and `kb_query` results carry the effective firmness of requirements and ADRs; hook snippets append `[firm]` or `[exploratory]`. The `kibi-usage` skill gains a "Decision firmness" section.

### Patch Changes

- Updated dependencies [e9b50db]
- Updated dependencies [df1a59b]
- Updated dependencies [5ad4319]
- Updated dependencies [c619886]
- Updated dependencies [adac6d1]
- Updated dependencies [f82d4f5]
- Updated dependencies [9f2eff3]
- Updated dependencies [0019f9e]
  - kibi-runtime@2.15.0
  - kibi-agent-core@0.4.0

## 2.4.1

### Patch Changes

- Updated dependencies [e00adf2]
- Updated dependencies [78e561d]
- Updated dependencies [fa208f1]
- Updated dependencies [1cee3b0]
- Updated dependencies [d973759]
- Updated dependencies [1b8d532]
  - kibi-agent-core@0.3.0
  - kibi-runtime@2.14.0

## 2.4.0

### Minor Changes

- 393f492: Large bootstrap plans no longer fall over when they take longer than the agent's MCP client is willing to wait. `kb_apply_plan` reports progress after every bootstrap action, so clients that reset their timeout on progress keep waiting, and `async: true` returns a `kibi.job.v1` receipt to poll with `kb_job_status` instead of holding the request open. If an apply is still cut off mid-action, `kb_apply_plan` with the journal's `recoveryJournalId` resumes it without hand-editing the journal and reclaims a source lock left behind by the dead process.

  `OperationContext` and `RuntimeOptions` gain an optional `onProgress` reporter (`OperationProgress`, `ProgressReporter` are exported from `kibi-runtime`). The bootstrap executor reports after each applied action; the MCP server forwards reports as `notifications/progress` when the request carries `_meta.progressToken`, and each report also pushes back the server's `KIBI_MCP_TOOL_TIMEOUT_MS`, which then bounds inactivity rather than the whole apply. `kb_apply_plan` accepts `async` (MCP only; it falls back to a synchronous apply when `kb_job_status` is not enabled) and its output contract admits the job receipt. Bootstrap recovery now accepts drift since the last checkpoint only when the journal is still `applying` with an active action that has no result: that action is re-applied, the result notes it, and the journal records it under `interruptedActions`; any other drift is still refused. `acquireWorkspaceMutationLock` takes a `reclaimDeadHolder` option; `kb_apply_plan` grants it only for a bootstrap recovery whose journal is `applying`, moves a dead holder's lock aside atomically, records it under `lockReclaims` in the journal, and keeps failing closed for live, unverifiable, corrupt or legacy owners. Bundled skills `kibi-bootstrap` 3.5.0 and `kibi-usage` 2.5.0 describe progress, async apply and journal recovery, and say never to edit `.kb/recovery`.

### Patch Changes

- Updated dependencies [393f492]
  - kibi-runtime@2.6.0

## 2.3.0

### Minor Changes

- b350869: Requirements, scenarios, tests, ADRs and observations now have to say why they exist. `kibi check` blocks a current entity whose body has no real context, `kb_compile_intent` requires a `context` for a new requirement, and bootstrap keeps the quoted source excerpt in the entity instead of only on the approval screen. Existing knowledge bases upgrade to schema 8 with `kibi migrate --yes`, which keeps every body byte-identical and only tags entities that lack context `review:context-missing`, recording their ids in `.kb/manifest.json`; the tag is honored only for those ids, so an agent cannot clear the check by tagging an entity itself. Run `kibi sync` afterwards.

  Entity bodies are split into sections by Markdown headings; `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` and `Evidence` headings count as context. A requirement counts only context headings, while scenarios, tests, ADRs and observation or meta facts count all prose. Context needs at least 12 words and a token-set Jaccard similarity below 0.8 against the title (and, for a requirement, `semantic_text`); symbols, flags, events and other fact kinds are exempt. New canonical rule `entity-context-missing` and advisory `entity-context-acknowledged` are registered, and `kb_upsert` (including dryRun) warns about the same finding. `requirementSemanticText` now excludes context sections, and every requirement authoring path writes `semantic_text` explicitly; the schema 8 migration pins it for existing requirements with the previous derivation so claim spans and hashes do not move. `kb_compile_intent` gains `context`, `sourceExcerpt` and `sourceReference` and renders statement, `## Context` and `## Source`; on update it replaces the statement and keeps the existing context sections byte for byte unless new context or source is supplied. `kb_plan_bootstrap` requires `excerpt` for `intent` and `observation` claims and persists it with the source title and reference in the created body. Search snippets come from the first context prose. Bundled skills `kibi-usage` 2.4.0 and `kibi-bootstrap` 3.4.0 document the per-type body contract and say never to invent a reason.

### Patch Changes

- Updated dependencies [b350869]
  - kibi-runtime@2.5.0

## 2.2.1

### Patch Changes

- 7f08632: Bootstrap no longer drops conditional claims ("If microphone access fails, the editor must ...") or obligations that mention a referent ("... any draft state that refers to it") as `invalid_write`; they become ready requirement candidates. Linking a scenario to an existing requirement with `kb_upsert` no longer requires resending its whole semantic inventory, and a review observation can quote the claim it is about without a `claim_key`. The bundled skills now show how to answer `provide_argument_bindings` from `kb_model` predicates and how to write scenarios from acceptance criteria.

  Technical summary: requirement steps built by `kb_plan_bootstrap`, the `kb_model` requirement path and typed logic plans take each inventory role from the semantic advisor (`advisorPropositionRole`), so the write-time proposition-complete check accepts what Kibi itself generated. The advisor classifies a clause as `definition` only when "means / is defined as / refers to / is called" is the main predicate of a sentence that asserts no obligation; inventories stored with the earlier `definition` role for such clauses still validate. `kb_upsert` on an existing `req` whose payload carries no `semantic_*` or `logic_claims` field and keeps the stored `title` and `text_ref` merges the stored ledger (and the stored `text_ref` when the payload omits it) before validation and writing; a payload that supplies ledger fields or changes the prose is checked as sent. The entity schema, the `kb_upsert` input schema and the Prolog shape check now let an `observation` or `meta` fact carry `claim_text` without `claim_key`; every other fact still needs both. `kibi-usage` 2.3.2 adds a predicate-binding retry example and a review observation payload; `kibi-bootstrap` 3.3.1 makes step 11 write scenarios from acceptance criteria with `assumes` links.

- Updated dependencies [7f08632]
  - kibi-runtime@2.4.1

## 2.2.0

### Minor Changes

- 44b2d0d: After bootstrap, agents now keep going instead of stopping at a knowledge base that holds only cited requirements. Previously the `kibi-bootstrap` skill ended with "hand off to the normal Kibi workflow" and no instructions, and its rule against direct `kb_upsert` left claims the plan could not write with no way to author them. Now a "deepen" step tells the agent what to author next, in the normal workflow and with the human informed.

  The bundled `kibi-bootstrap` skill is now 3.3.0. A new step 11 ("Deepen") runs after apply and close-out. It loads `kibi-usage` and hands every claim suppressed as `invalid_write` or listed in `sourceOnlySignals` to `kb_model` and `kb_upsert` with its statement and `sourceId:reference` citation. It proposes a scenario from acceptance criteria (`specified_by`) for each persisted requirement, runs `kb_model` with `mode: "predicates"` on each one, and records any undeclared conflict or open question as a `review:conflict` or `review:open-question` observation. The safety boundary now states that the direct-`kb_upsert` prohibition covers the bootstrap plan's own writes, not this post-bootstrap authoring. Step 5 sends unplanned claims to step 11, and the report step is renumbered 12.

### Patch Changes

- ec26130: Bootstrap now keeps what the onboarding interview leaves unsettled. Previously every declared claim was treated as intended behavior, and contradictions between sources or open questions had no place in the plan, so they stayed in the agent's own notes and were lost after apply. Now a claim can be marked as an observation or an open question, and conflicts between claims can be declared. Each is kept in the KB as a cited review fact instead of becoming a requirement.

  `kb_plan_bootstrap` accepts `bootstrapContext.intentClaims[].kind` (`intent` by default, `observation`, `open_question`) and `bootstrapContext.conflicts[]` (`claimReferences` of two to ten `{ sourceId, reference }` pairs plus a `note`). Observation and open-question claims become `fact_kind: observation` candidates with the claim's citation evidence and `text_ref: <sourceId>:<reference>`; open questions are tagged `review:open-question`. Each conflict becomes a `fact_kind: observation` candidate tagged `review:conflict` that cites every referenced claim; a conflict naming an undeclared claim is reported in `diagnostics`. Kinds and conflicts are part of `declaredContext` and the plan hash (the default `intent` kind is omitted, so existing plans keep their hash), and the facts go through the same plan-time write validation as every other candidate. The `kibi-bootstrap` skill (3.2.3) updates the harvest, declare and approval steps.

- 094fcae: Bootstrap now links your declared intent to the code even when you declare many claims. Previously declared intent claims used up the shared `maxCandidates` budget, so with 50 or more claims every symbol, test and repository document Kibi found was suppressed as `over_limit`, and the plan to approve listed hundreds of suppression rows. Now claims sit outside the budget, generic Markdown stays out of claim-driven plans unless you ask for it, and suppressions are summarized as one count per reason.

  `kb_plan_bootstrap` applies `maxCandidates` (default 50) only to discovered candidates, independent of how many declared `intentClaims` are planned, and reports one `N discovered candidate(s) exceeded maxCandidates` diagnostic instead of the old "discovered candidates get no slots" note. `includeGenericMarkdown` defaults to `false` when `bootstrapContext` declares `intentClaims` (a diagnostic states it) and to `true` otherwise; an explicit value always wins, and the input schema no longer advertises a fixed default. `tldr` and a new `Suppressed candidates by reason` diagnostic aggregate `suppressedCandidates` per reason; the full rows are unchanged. The `kibi-bootstrap` skill (3.2.2) updates step 5 accordingly.

- Updated dependencies [ec26130]
- Updated dependencies [094fcae]
- Updated dependencies [44b2d0d]
  - kibi-runtime@2.4.0

## 2.1.2

### Patch Changes

- 564b171: Bootstrap plans no longer drop the intent claims you declared from tracker, wiki or spec sources when the repository has many candidates. Previously the default 50-candidate cap could silently discard every claim from one source, and two markdown lines that restated one rule could leave an approved plan half-applied. Now every declared claim is planned, each source reports how many of its claims were planned, and a plan that plans none of an authoritative source's claims asks for context instead of reporting ready.

  `kb_plan_bootstrap` applies `maxCandidates` only to discovered candidates. Candidates that would rewrite an already-planned entity with different content are suppressed as `duplicate_entity`, and the write-time `claim_key` grounding check now also runs at plan time against planned writes, suppressing mismatches as `invalid_write`. The plan adds one `Knowledge source …` diagnostic per declared source. The `kibi-bootstrap` skill (3.2.1) tells agents to read those diagnostics and no longer advises against `maxCandidates`.

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

- Updated dependencies [564b171]
- Updated dependencies [1cddf4d]
- Updated dependencies [2a2b2db]
  - kibi-runtime@2.3.2
  - kibi-agent-core@0.2.1

## 2.1.1

### Patch Changes

- Agents now pick up the `kibi-bootstrap` skill for onboarding work beyond seeding a new knowledge base: reviewing a plan or preview, judging approval readiness, diagnosing a blocked or failed bootstrap, and applying an approved plan. The skill starts every task with `kb_status`, routes review and repair tasks to a read-only preview, and checks before applying that the plan matches the approved one field for field, including `suppressedCandidates`. In paired SkillOpt runs, 10 cells per variant, the new skill scored 95 against 70 for the previous one. It applied approved plans that the previous skill failed to apply, and it had no security failures where the previous skill had two.

  Skill `kibi-bootstrap` 3.2.0 rewrites the frontmatter `description` and the body. Every other frontmatter field and every resource stays the same. The candidate was drafted, evaluated and confirmed on a fresh cohort with the SkillOpt campaign workflow, using the Claude Code target host.

- Updated dependencies
  - kibi-runtime@2.3.1

## 2.1.0

### Minor Changes

- f8fff87: The telemetry acceptance and remediation reports now show whether agents look requirements up before they change requirement-linked code. A new `lookup_before_first_edit` metric gives, per host session, the share of sessions that ran `kb_search` or `kb_query` (through MCP or the CLI) before their first edit of a file whose symbols implement a requirement. Sessions that edited first appear in the report with the file and its exact `.kb/usage.log` line. The data comes from opt-in hook rows that every Kibi host plugin now writes when `KIBI_DIAGNOSTIC_MODE` is set; nothing is recorded otherwise.
  - `kibi usage-metrics` / `kb_check` telemetry acceptance: new metric `lookup_before_first_edit` (threshold `>=` policy `lookupBeforeFirstEditMinimum`, default 1) with evidence `unguidedEditPaths` and `lookupOperations`. It is `not_applicable` when no host hook recorded a requirement-linked edit, so logs without hook rows are judged as before. A failed metric adds the advisory diagnostic `lookup_before_first_edit_bypassed` (rank 35).
  - `kibi usage-remediation`: one event item per session whose first linked edit had no earlier lookup, pointing at that hook row.
  - `parseTelemetryUsageLog` still returns only Kibi operation rows; hook rows stay attached to the returned array (read them with `partitionTelemetryUsage`). Remediation `logLine` values now count hook rows and blank lines, so they match the file.
  - `kibi-agent-core/hook-usage-log`: shared `appendHookUsage` / `appendHookUsageRows`, `kbUsageTrace` and `editTraces`. Hook rows (`interface: "hook"`) carry `host`, `session_id`, `hook_action` (`kb_usage` or `edited`), `kb_operation`, `path`, `path_kind` and `requirement_ids`. `hostKbOperation` recognizes MCP tool names and `kibi <route>` shell commands; `extractEditedPaths` reads `apply_patch` headers.
  - Claude Code: `edited` rows now carry the file's `requirement_ids`, and every row names its `host`. Cursor (`postToolUse`), Codex and ZCode (`PostToolUse`) and OpenCode (`tool.execute.after`) now write the same `kb_usage` and `edited` rows.

- 1012d1c: When an agent edits a file that implements a requirement, every Kibi host plugin (Claude Code, Cursor, Codex, ZCode and OpenCode) now says what that requirement must keep true and the decision behind it, not just its ID. The extra lines come from the requirement's linked facts and ADR, so agents see the constraint before they change the code. All hosts build the snippet with one shared builder in `kibi-agent-core`, so they show the same lines within each host's size limits, and none of them presents a superseded or retired requirement as current.
  - New `kibi-agent-core/snippets` export: `fileKnowledgeSnippet`, `requirementGroundingLines`, `editKnowledgeContext`, `editFocus` and `createEntitySummarizer`. Edit snippets add "`<REQ>` must keep true: …" (up to two facts linked via `constrains`, `requires_property`, `requires_predicate` or `requires_rule`) and "Decision: `<ADR>`" for the lead requirement. Read snippets keep the requirement and test lines only.
  - A superseded, deprecated or retired lead requirement gets no "must keep true" or "Decision" lines, so retired policy is not shown as current.
  - Claude Code: the `PreToolUse` edit snippet now comes from the shared builder (no change in content).
  - Cursor: `preToolUse` edit guidance and `beforeReadFile` / read guidance include the shared snippet for files whose symbols implement a requirement, followed by the existing "query before you change it" follow-up.
  - Codex: `PreToolUse` on `apply_patch` (and other edit tools) returns the snippet as `additionalContext`, for up to three changed files per call and once per file per session. Paths come from the patch's `*** Update/Add/Delete File:` headers.
  - ZCode: `PreToolUse` on edit tools returns the snippet as `additionalContext`, including "The edit is inside `<symbol>`" when the edited text is found, once per file per session.
  - OpenCode: the edit-guidance system prompt adds one "must keep true … Decision …" bullet (one fact) for the focus file, within the existing word budget.
  - `readEntitySummary` returns frontmatter `links` (plain entries read as `relates_to`; `type` and `target` in either order) merged with the entity's records in `.kb/relationships` shards, so grounding stored only in shards still reaches the snippet.
  - Session and discovery hints point at `kb_search` questions and its answer layer instead of asking for `rankingMode: "intent-v1"`, which is now the default.

### Patch Changes

- 89870c1: Bootstrap now checks its write actions before review and application, so ordinary require/forbid claims can be applied without malformed facts or semantic-inventory failures. Invalid and ungroundable claims remain cited authoring follow-ups; product intent receives priority over repository observations, and excluded or unreadable candidates are reported. Deterministic failures stop in a terminal journal with committed actions listed and guidance to re-plan; interrupted writes still recover.

  Encode polarity as an `eq` boolean `true` comparison with a require/forbid modifier in the shared strict builder, retaining existing stable IDs. Add writer-schema and semantic-inventory preflight, per-claim extraction diagnostics, task-list normalization, selection accounting, and terminal failure reporting through CLI/MCP status and result envelopes.

  Migration: KB schema 7 makes `strict-fact-shape` a blocking canonical check. Run `kibi migrate --yes`, then `kibi sync`. The migration rewrites legacy polarity-only property facts to the typed boolean encoding while preserving IDs, polarity, relationships, and document bodies. Other malformed strict facts require explicit correction; they are not treated as proof.

- 15356de: Host hooks no longer ask for a `kb_check` after a `kb_upsert` dry run. A dry run only validates, so the Cursor, Codex, ZCode and OpenCode hooks now count it as validation rather than a KB write.
  - `extractKbMcpToolCall` reports `kb_upsert` with `dryRun: true` as `kb_validate_upsert`.
  - OpenCode's freshness evidence records a dry-run upsert as `kb_validate_upsert`, which carries no mutation evidence.

- Updated dependencies [f4c81c4]
- Updated dependencies [89870c1]
- Updated dependencies [ebb2491]
- Updated dependencies [d25a626]
- Updated dependencies [15356de]
- Updated dependencies [f8fff87]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
  - kibi-runtime@2.3.0
  - kibi-agent-core@0.2.0

## 2.0.2

### Patch Changes

- 25f11b1: The badge that `kibi init --github` adds to your README now links to the published explanation of the `% proven` metric at https://looted.github.io/kibi/ instead of the GitHub rendering of the Markdown source. The Kibi documentation site moved to the root of that domain, with the requirement-health report still under `/kibi-report/`. The Cursor and OpenCode package READMEs also link to the published guides, so the links work when you read them on npm.
  - cli: `KIBI_METRIC_DOCS_URL` points at `https://looted.github.io/kibi/guide/github-integration.html#what-the-badge-means`.
  - cursor, opencode: README setup and troubleshooting links point at the published guide pages instead of repository-relative or GitHub blob URLs.
  - repo tooling (not published): the docs site builds into the GitHub Pages root and renders `llms.txt` as one H2 link list per catalog group from the shared page metadata.

- 0128b56: Kibi now helps agents keep one shared vocabulary instead of letting every requirement invent its own. `kibi check` warns when two unrelated requirements state the same obligation. Units are compared in canonical form, so "30 min" matches "1800 s", and each warning names the exact facts involved. It also flags subject keys copied from a requirement ID, subject keys that don't follow `component.aspect`, predicates whose arguments read like prose, and entity files whose name doesn't match their ID. All of these are non-blocking warnings or info notes, so existing knowledge bases keep passing.

  When you model a new requirement, Kibi now ranks the subjects that already exist and either reuses one or explicitly declares a new one. It also flags claims that look like possible duplicates. An intentional restatement can be recorded with the new `restates` relationship. Skills and docs now recommend naming entities by the behavior they govern (`REQ-cli-gc`) instead of a sequence number (`REQ-042`). Existing numbered IDs stay valid.

  Predicate schemas can now declare the allowed values for an argument, plus the old spellings that map onto them. New facts must use those values. `kibi check` reports predicate facts that don't match any schema, and `kibi migrate` can fix the mechanical cases after you approve the plan hash. It moves a fact to the only namespace whose schema matches, and rewrites old spellings to the declared value. Everything that needs judgment stays a review item.
  - core: new `semantic_quality.pl` (`entity-id-style`, `domain-redundancy`, `domain-implication`, `subject-key-identity`, `subject-key-shape`, `ontology-quality`) and `units.pl`. Unit canonicalization is used for comparison only, and unknown or ambiguous units such as `KB` are never equated. Adds the `restates` req→req relationship and an optional `diagnosticSeverity` in the rule registry. Adds `:- encoding(utf8)` to modules that contain non-ASCII text.
  - cli/mcp: `restates` is wired through the extractors, schemas, and mutation paths. `entity-id-style` warnings are reported on `kb_upsert` creates and on staged added or renamed entity files. `kb_model_requirement` returns `vocabularyAlignment` (subject decision, candidates, redundancy candidates, stamps, `fallbackUsed`). Ontology-quality thresholds can be set with `KIBI_ONTOLOGY_QUALITY_MAX_SINGLETON_RATIO` / `KIBI_ONTOLOGY_QUALITY_MIN_FACTS`. `kb_compile_intent` create mode now keeps a caller-supplied `requirementId`. `kibi check --staged` now also prints its pass line when metadata-only staged changes have only advisory findings, matching the staged-symbol path.
  - cli/mcp: `predicate_schema` facts accept `argument_constants` and `argument_aliases`, stored like `rule_ir` as JSON. `kb_upsert` / `kb_validate_upsert` reject malformed vocabularies and predicate facts that use undeclared values or aliases. `kb_suggest_predicates` binds aliases to their constant and leaves undeclared values unbound. The new advisory TypeScript rule `predicate-schema-conformance` checks predicate facts against project schemas and the built-in catalog. Its mechanical repairs become automatic `predicate_schema_alignment` migration actions that carry the exact `kb_upsert` input and re-read the fact before writing.
  - core: `ontology-quality` findings name the prose-like arguments.
  - plugin-sdk: new `kibi.vocabulary-alignment.v1` capability (`rankSubjects`, `compareClaims`) with result validators.
  - plugin-builtin: deterministic offline provider (IDF-weighted subject ranking and negation- and quantity-aware claim similarity).
  - plugin-jev: Jev-backed provider. It runs in replace, augment, or shadow mode with builtin fallback, and makes network calls only when it is activated for `kb_model_requirement`. `kb_check` never calls a provider.
  - runtime and agent adapters: regenerated skill mirrors with the naming guidance and `restates` direction docs.

- Updated dependencies [d6026da]
- Updated dependencies [f01838e]
- Updated dependencies [f01838e]
- Updated dependencies [0128b56]
  - kibi-runtime@2.0.2

## 2.0.1

### Patch Changes

- This coordinated release includes the OpenCode adapter and VS Code extension after their package manifests were reformatted. Their runtime behavior and package metadata values are unchanged.
  - Publish fresh package versions for the two manifest-only changes alongside the other packages changed since the previous versioning commit.

- Updated dependencies [783cc75]
- Updated dependencies [783cc75]
- Updated dependencies [217b044]
- Updated dependencies [188f875]
- Updated dependencies [8985874]
- Updated dependencies [aabd57f]
- Updated dependencies [db07d8f]
- Updated dependencies [f33a665]
  - kibi-runtime@2.0.1

## 2.0.0

### Major Changes

- 812c201: Kibi's proof layer is now runner-neutral: any test runner, script, or harness can prove requirements, and Playwright is no longer built into the proof model.
  - `kibi prove` replaces `kibi verify` as the single command to run configured proof producers and record evidence. Proof contracts (`kibi.proof-contract.v1`) declare explicit obligations (`symbol_id` + `target`) executed by a configured integration in `.kb/proof/integrations.json`; `kibi proof inspect` discovers test infrastructure deterministically; one producer run can satisfy many test contracts, and re-ingestion is idempotent.
  - Evidence moves to the `kibi.proof-run.v1` artifact (typed environment, run-level outcome, factual attempt history with `native_case`/`aggregate_run` provenance) evaluated into `kibi.proof-receipt.v1` receipts bound to the live snapshot, contract hash, and effective execution fingerprint. Command proof is the universal fallback, so every project can prove requirements without a first-party framework adapter; strict first-attempt policy never upgrades unknown attempt history into passing evidence.
  - Breaking removals: `kibi verify`, `kb_ingest_verification`, `kibi.playwright-run.v1`, `verification_contract`/`verification_receipts` entity fields (replaced by `proof_contract`/`proof_bindings`/`proof_receipts`), the `required_case_symbols`×`required_projects` Cartesian contract, and `retries` fields. Migrate by re-running `kibi prove` after bootstrap configures proof for your repository.

  DRY: hard cutover to the proof-evidence protocol across CLI, MCP, runtime skills, Prolog proof evaluation, coverage/repair/report surfaces, agent skills, and repository self-proof (packed e2e steps now execute through `kibi prove --all`).

### Patch Changes

- 3de05e9: Unit coverage can now reach leftover CLI, OpenCode, MCP, and SkillOpt
  branches without changing product behavior. Helpers that were previously
  private (package version, pending relationship recovery, relationship-delete
  migration, advisory empty-event policy, daemon and CLI entrypoints, comment
  suggestion reset, source-hash warnings) are testable, and a vanished
  relationship shard after a successful commit is reported as a repair instead
  of being silently skipped.
  - Export small CLI, OpenCode, MCP, and SkillOpt test seams and report vanished relationship shards.
  - Keep migration `--yes` and legacy-delete blocks unchanged.

- 2cc5646: OpenCode bootstrap capability detection can now be reset between tests so cached host probes do not leak across cases. Plugin behavior for operators is unchanged; only the test-facing cache helper is new.
- a3878e9: Unit coverage can now execute leftover defensive branches in CLI, MCP, and
  OpenCode without lowering Codecov gates. Previously unreachable catch,
  tie-break, workspace-escape, and package-walk paths are exported as small
  helpers and covered by in-process remaining-coverage tests.
  - Export leftover defensive helpers and add remaining-coverage tests.
  - Keep migration `--yes` and delete `migrationRequired` blocks unchanged.

- Updated dependencies [4b8594f]
- Updated dependencies [b1682f1]
- Updated dependencies [ee0dc49]
- Updated dependencies [812c201]
- Updated dependencies [5999143]
  - kibi-runtime@2.0.0

## 1.0.0

### Major Changes

- 9e6fb3f: Kibi now uses one opinionated project contract: all Kibi-managed knowledge lives under `.kb/`, check enforcement is owned by the installed Kibi version, and projects can no longer weaken health by disabling rules or relocating entity paths in `.kb/config.json`. Existing repositories must run `kibi migrate --yes` to move legacy `documentation/...` knowledge into the canonical layout and adopt `.kb/manifest.json`.

  Advisory modeling checks still run by default, but they report as non-blocking quality diagnostics instead of failing `kibi check`. Migration rewrites the old blanket `.kb/` gitignore stanza so authored lanes are trackable, and a malformed leftover `config.json` blocks the one-way cutover instead of guessing default paths.
  - Remove user-configurable entity paths and persistent `checks.rules` overrides; retire `.kb/config.json` after migration.
  - Introduce `.kb/manifest.json` for Kibi-owned lifecycle metadata (schema version, semantic backfill state).
  - Add one-way legacy storage migration (`documentation/` and custom configured paths → `.kb/<lane>/`).
  - Split check results by enforcement class: canonical → blocking violations; advisory → quality diagnostics; migration → explicit `--rules` only. Default execution is derived from the class (no separate `runsByDefault` flag).
  - Normalize legacy Kibi `.gitignore` fences during init and migrate; treat `.kb/migrations/` as derived runtime state.
  - Fail closed when leftover `.kb/config.json` cannot be parsed.
  - Update init, sync, hooks, staged evidence, doctor, migration-plan, and integration packages for canonical paths.
  - Generate the requirement-health report on pull requests as a `kibi-pr-report` artifact; keep GitHub Pages deployment on the default branch only.
  - OpenCode treats canonical `.kb/` entity lanes as knowledge that requires evidence; only derived runtime trees (and leftover `config.json`) are ignored.
  - Cursor and Codex hook path policy treat canonical `.kb/` lanes as tracked knowledge, not opaque compiled-store paths.
  - Pending relationship shards are not treated as symbols manifests during source discovery.

- 4c75e4d: Kibi onboarding now separates repository initialization from teaching Kibi about an existing codebase. After `kibi init`, an agent can run the `kibi-bootstrap` workflow to produce a reviewable, hash-bound plan and apply the exact approved plan safely. The old autopilot and init-kibi public names are removed so new users see one clear bootstrap path.
  - Replace `kb_autopilot_generate`/`autopilot-generate` with `kb_plan_bootstrap`/`plan-bootstrap`.
  - Add `kibi.bootstrap-plan.v1` validation, deterministic approval hashes, dependency ordering, stale-plan checks, and typed bootstrap recovery through `kb_apply_plan`.
  - Synchronize the four canonical skill mirrors and update client adapters, docs, fixtures, and SkillOpt cases.

### Minor Changes

- a2acea9: Kibi now has a source-first, exact-Git runtime contract for first-party
  adapters. CLI JSON and MCP structured results share a versioned envelope with
  effect and repair information, while branch stores are hashed and explicitly
  identity-bound. The mutation path can author tracked source documents and
  canonical relationship shards without staging or committing them.
  - Add the `kibi-runtime` first-party integration package.
  - Add exact branch-store manifests, explicit legacy migration/quarantine, and
    typed result/effect contracts.
  - Add source-first document writes, relationship-shard updates, and deletion
    approval plans.

### Patch Changes

- Updated dependencies [a2acea9]
- Updated dependencies [e3fd1f2]
- Updated dependencies [9e6fb3f]
- Updated dependencies [3d7d04f]
- Updated dependencies [7bc4f61]
- Updated dependencies [7654339]
- Updated dependencies
- Updated dependencies [3cb9545]
- Updated dependencies [8d25c5c]
- Updated dependencies [b97329a]
- Updated dependencies [4c75e4d]
- Updated dependencies [b746960]
  - kibi-runtime@1.0.0

## 0.19.6

### Patch Changes

- Existing Kibi installations now receive an agent-guided migration workflow instead of opaque repair advice. Status, checks, and coverage expose one deterministic, hash-bound action plan; agents can safely apply only explicitly approved automatic repairs while semantic, proof, package, and operator work remains visible for review. This makes damaged or legacy KBs recoverable without direct `.kb` edits and gives every run an auditable post-application readback.
  - Add `kibi.migration-plan.v2` fragments to the 21-operation surfaces and support hash/action authorization in `kb_apply_plan` and `kibi migrate --apply-safe`.
  - Add lazy status/planning and deterministic schema, branch, storage, coordinate, and recovery action execution with workspace-root-safe CLI/MCP parity.
  - Refresh agent skills, traceability fixtures, and SkillOpt coverage for migration safety boundaries and five-axis closeout reporting.

- Updated dependencies
  - kibi-cli@0.21.0

## 0.19.5

### Patch Changes

- Dogfood projects now get branch-local knowledge bases that follow the exact Git ref, actionable stale-source diagnostics, and a sanctioned relationship cleanup path. Verification receipts and packed package provenance are stricter and reproducible, while agents receive conservative symbol-recovery guidance and explicit interim-state signals. This prevents silent `master`/`main` drift and makes passing E2E evidence distinguishable from complete semantic proof.
  - Remove implicit branch-name normalization and add previewed legacy branch migration.
  - Add exact relationship deletion, v2 receipt/schema parity, status diagnostics, dogfood package manifests, and SkillOpt cases.

- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [7ddbaff]
- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [9d71304]
  - kibi-cli@0.20.0

## 0.19.4

### Patch Changes

- Updated dependencies
- Updated dependencies [3ac9a89]
  - kibi-cli@0.19.0

## 0.19.3

### Patch Changes

- Updated dependencies
  - kibi-cli@0.18.0

## 0.19.2

### Patch Changes

- 5e4e126: Agents no longer treat Kibi's CLI as an MCP fallback. MCP tools and the trusted project-local CLI are presented as peer surfaces over the same 18 operations, and agent guidance now selects whichever interface is visible and approved in the current environment. The CLI's `--input` JSON routes remain first-class for agent automation, with no preference order implied.
  - Reframe `kibi-usage` Interface Selection and the operation-access preference column to peer surfaces.
  - Update OpenCode prompt injection, enforcement, and init-kibi guidance.
  - Update the MCP init-kibi prompt and the staged-impact evidence resolution text.
  - Re-sync the Cursor and Codex skill bundles.

- 2a85fc8: Kibi can now track whether every atomic clause in a normative requirement has a queryable logical representation. Readable prose remains intact, while stable claim keys, linked strict-property or predicate facts, and a requirement manifest expose incomplete modeling before it silently weakens contradiction detection. Exact opposite polarities over the same ground predicate now produce a contradiction.
  - Remove repository-specific release and optimizer-corpus text from `kibi-usage`.
  - Add portable clause-complete prose-to-ground-predicate/property guidance and examples.
  - Preserve logical claim and predicate-schema fields through Markdown sync.
  - Add semantic-advisor clause inventories, merged claim manifests, and the `logic-coverage` check.
  - Enable manifest validation by default and report every current unmanifested requirement as explicit backfill debt.
  - Detect exact `assert`/`deny` conflicts over the same ground predicate.
  - Normalize trailing clause punctuation so formatting variants share one claim identity.
  - Enforce a one-claim/one-ground-fact mapping and reject duplicate logical terms masquerading as separate coverage.
  - Preserve every target when exact query results contain repeated relationship types.
  - Keep semantic-advisor readiness partial until every normative claim has a distinct logical grounding slot.
  - Drain machine-readable CLI output before the explicit process exit so large results are complete without leaving runtime handles alive.
  - Preserve and enforce claim-key patterns, uniqueness, and paired provenance through MCP schema registration.
  - Synchronize the corrected skill into the Codex and Cursor bundles.

- Updated dependencies [5e4e126]
- Updated dependencies [6d66110]
- Updated dependencies [750ff49]
- Updated dependencies [2a85fc8]
- Updated dependencies [a28d325]
- Updated dependencies [38f72bf]
- Updated dependencies [2d93976]
- Updated dependencies [2f9073c]
- Updated dependencies [a52b592]
  - kibi-cli@0.17.0

## 0.19.1

### Patch Changes

- Updated dependencies [80d5173]
- Updated dependencies
- Updated dependencies
- Updated dependencies [b2b1792]
- Updated dependencies [610b5be]
  - kibi-cli@0.16.0

## 0.19.0

### Minor Changes

- a0fee4a: OpenCode plugin guidance now describes MCP and CLI as peer surfaces. Agents can select the available trusted capability while preserving the same discovery, mutation, and validation workflow.
  - Document visible MCP tools and trusted project-local CLI JSON routes as equivalent operation surfaces.
  - Keep the blocked-state guidance when neither safe interface is available.

### Patch Changes

- 23e815a: Agents can now keep using Kibi when MCP tools are unavailable but a trusted project-local CLI is ready. Guidance across Cursor, OpenCode, and MCP documentation now selects the interface by capability and stops for operator action only when neither safe surface is available.
  - Replace MCP-exclusive guidance with the visible-MCP, trusted-CLI JSON route, and blocked state machine.
  - Preserve direct `.kb/` access prohibitions, discovery-before-mutation, sequential writes, and completion validation gates.

- 0a8a5d3: CLI and MCP users now receive real requirement-modeling and predicate-suggestion plans through the same shared operation executors. Prolog-backed status and reports work reliably again, nested skill commands accept JSON input, and compatibility errors no longer block parity verification.
  - Move modeling execution into `kibi-cli` and keep MCP handlers as thin adapters.
  - Split modeling internals into reviewable modules and use the operation workspace context for migration checks.
  - Restore compatible Prolog query, validation, deletion, and error behavior.
  - Align the MCP dependency range with the released CLI version and remove silent OpenCode catches.

- Updated dependencies [6abc7ea]
- Updated dependencies [212fe1c]
- Updated dependencies [8c3a2e9]
- Updated dependencies [6c132ee]
- Updated dependencies [cafa25f]
- Updated dependencies [0a8a5d3]
- Updated dependencies [212fe1c]
- Updated dependencies [a0fee4a]
- Updated dependencies [c229a35]
- Updated dependencies [6c132ee]
- Updated dependencies [212fe1c]
- Updated dependencies [6c132ee]
- Updated dependencies [efa3c7e]
  - kibi-cli@0.15.0

## 0.18.1

### Patch Changes

- da91ada: OpenCode guidance now emits safer Kibi impact-check snippets for edited source paths and cleaner advisory diagnostics during background maintenance. Paths with quotes or other JSON-sensitive characters are escaped correctly, and advisory failures stay focused on actionable Kibi review work instead of noisy implementation detail.
  - JSON-escape edited source paths before embedding them in `kb_check` guidance.
  - Clean advisory diagnostic handling in the OpenCode sync scheduler.
  - Add regression coverage for source-path escaping and advisory diagnostic quality.

- Updated dependencies [6830005]
- Updated dependencies [c7126dd]
- Updated dependencies [da9da64]
  - kibi-cli@0.14.1

## 0.18.0

### Minor Changes

- f1db710: OpenCode background checks now surface advisory Kibi quality diagnostics without turning a clean check into an operational plugin failure. Users get concise structured maintenance logs for review-only findings while hard `kibi check` violations keep the existing failure behavior and exit status. The CLI check command also exposes a JSON format so background integrations can consume the same structured diagnostics reliably.

  Technical summary:
  - Add `kibi check --format json` output with `structuredContent.violations`, `count`, `diagnostics`, and `qualityDiagnostics`.
  - Run OpenCode targeted background checks with JSON output and parse non-blocking `qualityDiagnostics` on successful checks.
  - Log advisory diagnostic summaries through structured warning logs, preserving terminal silence and existing hard check failure routing.

### Patch Changes

- Updated dependencies [48b65b9]
- Updated dependencies [f1db710]
- Updated dependencies [f1db710]
- Updated dependencies [439cb2e]
- Updated dependencies [f1db710]
- Updated dependencies [cb8d977]
- Updated dependencies [224f18b]
  - kibi-cli@0.14.0

## 0.17.0

### Minor Changes

- Kibi now gives agents source-impact feedback while they are still editing, instead of waiting for the commit hook to be the first signal. Meaningful source edits can be checked through MCP with changed-file impact diagnostics, so agents see coarse symbol ownership, stale symbol evidence, and semantic-review prompts while the source context is fresh. OpenCode, Cursor, and Codex adapters now steer agents toward that MCP-first workflow and keep CLI/hooks as the later safety net.

  Technical summary:
  - Add reusable CLI changed-file impact diagnostics and export them for MCP consumption.
  - Extend MCP `kb_check` with source-file impact options and structured impact output.
  - Update OpenCode, Cursor, and Codex guidance/hooks to request impact-enabled `kb_check` after source edits.
  - Document semantic-review diagnostics and class-member granularity expectations.

### Patch Changes

- Updated dependencies
  - kibi-cli@0.13.0

## 0.16.0

### Minor Changes

- 7a5639f: OpenCode users now get the latest compatible Kibi plugin automatically on startup. This keeps prompt guidance and background maintenance fixes current without requiring users to manually clear OpenCode's plugin cache. Projects that need a fixed plugin can pin an exact semver entry such as `kibi-opencode@0.15.0`, and the updater will respect it.
  - Add a startup auto-updater for the cached `kibi-opencode` OpenCode plugin package.
  - Add `autoUpdate` plugin config, defaulting to `true`, with `false` disabling the updater.
  - Respect exact semver pins in the OpenCode `plugin` array while leaving `kibi-cli`, `kibi-mcp`, and `kibi-core` untouched.

## 0.15.4

### Patch Changes

- 4612928: Clarify that the OpenCode plugin is optional and does not replace the base Kibi CLI or MCP server packages. Users should install and configure `kibi-cli`, `kibi-mcp`, and `kibi-core` in their project first, then add `kibi-opencode` only when they want OpenCode-specific guidance and background maintenance.
  - Document project-local package-manager execution separately from plugin loading.
  - Clarify that the plugin expects the project-local `kibi` CLI to be resolvable for internal maintenance.

- Updated dependencies
  - kibi-cli@0.12.3

## 0.15.3

### Patch Changes

- 8b73781: Bootstrap guidance is now easier for agents to apply correctly in OpenCode. The `/init-kibi` workflow and bundled Kibi usage skill explain that OpenCode can expose canonical `kb_*` MCP tools with a `kibi_` server prefix, and autopilot bootstrap output now includes an explicit `applyPlan` so agents can preview exact writes before asking for approval.
  - `kibi-mcp`: expose aggregate `structuredContent.applyPlan`/top-level `applyPlan` from `kb_autopilot_generate`, preserve `/init-kibi` as a post-hoc bootstrap prompt, mention it in visible output, and advertise typed fact fields in the `kb_upsert` input schema.
  - `kibi-opencode`: document the OpenCode `kibi_kb_*` tool-name convention in `/init-kibi` alias guidance and README.
  - `kibi-cli`: update the bundled `kibi-usage` skill with host-prefix guidance for OpenCode users.

- Updated dependencies [8b73781]
- Updated dependencies [35f3944]
  - kibi-cli@0.12.2

## 0.15.2

### Patch Changes

- Updated dependencies
  - kibi-cli@0.12.0

## 0.15.1

### Patch Changes

- OpenCode users no longer receive automatic or manual Kibi brief delivery from the plugin. Prompt guidance, background sync, smart enforcement, and KB freshness reminders remain available without brief generation, brief toasts, or brief TUI routes. This reduces noisy single-file briefing behavior while preserving the core Kibi guidance loop.

  Technical summary:
  - Regenerate OpenCode dist after removing idle, prompt, and TUI briefing paths.
  - Keep non-brief prompt guidance and sync/check functionality intact.

- Updated dependencies
  - kibi-cli@0.11.3

## 0.15.0

### Minor Changes

- 818858d: OpenCode sessions now surface a visible KB freshness status when source, test, or documentation changes leave the Kibi knowledge base unresolved. The plugin detects meaningful changes and requires agents to resolve KB impact as updated, no-impact with rationale, or deferred before completion. No new public commands were added — all enforcement uses existing MCP tools and the existing `kibi check --staged` hook boundary.

  ***
  - feat: add internal KB freshness state machine and evidence store (kibi-opencode)
  - feat: add meaningful-change classifier to distinguish source/document edits from lockfiles and build artifacts
  - feat: extend enforcement policy to accept structured KB freshness evidence in checkpoint evaluation
  - feat: wire tool-event observation and freshness evaluation into the OpenCode plugin lifecycle
  - feat: surface visible `🧠 **Kibi freshness required**` block when KB impact is unresolved
  - test: add staged-impact-contract test coverage for pre-commit hook backstop

### Patch Changes

- 4aa9830: Kibi now has a reusable markdown skill subsystem across CLI, MCP, and OpenCode. The CLI exposes bundled skills with manifest validation and safe resource loading. The MCP server provides progressive-disclosure tools (`kb_skills_list`, `kb_skills_load`, `kb_skills_read`) for agents to discover and read skills without starting Prolog or touching the KB. OpenCode routes its guidance through the `kibi-usage` skill, giving agents a single source of truth for Kibi usage patterns. An official `kibi-usage` skill bundle ships with all three packages, covering fact lanes, relationship directions, and canonical workflows.
  - feat(cli): add markdown skill loader with manifest types, validation errors, secure path/resource validation, and size limits
  - feat(cli): expose `kibi-cli/skills` public export with `skills list`, `skills load`, `skills read`, `skills validate`
  - feat(mcp): add `kb_skills_list`, `kb_skills_load`, `kb_skills_read` tool definitions, handlers, runtime wiring, and docs rendering
  - feat(mcp): resolve bundled skills from packaged source assets when running from compiled CLI output
  - feat(opencode): route agent guidance through `kibi-usage` skill, add `kb_skills_load` to tool listings
  - docs: add official `kibi-usage` skill with fact lanes, relationship directions, and workflow guidance
  - test: add mock-free MCP handler tests against real bundled `kibi-usage` skill, including invalid skill and resource errors
  - test: add CLI skill unit coverage for valid bundles, validation errors, traversal/symlink escapes, oversize limits

- b5c53ad: OpenCode users will now see reliable Kibi package versions in the startup toast regardless of whether the plugin is loaded from a repo-local copy or an installed package. The toast now displays opencode, mcp, cli, and core versions alongside structured logging. A 3-tier runtime resolver gracefully handles any resolution mode without throwing.

  ***
  - feat: embed package version metadata into dist/version-metadata.json at build time
  - feat: display kibi-opencode, kibi-mcp, kibi-cli, and kibi-core versions in startup toast
  - feat: add 3-tier runtime resolver (generated-dist, workspace-packages, unknown) that never throws
  - feat: include structured version metadata and unknownVersions in startup log body

- Updated dependencies [4aa9830]
  - kibi-cli@0.11.1

## 0.14.0

### Minor Changes

- 5d1bd5a: OpenCode guidance now uses one lifecycle enforcement policy for created, edited, and deleted relevant files. In hard mode, authoritative Kibi roots get a single aggregated checkpoint block that tells agents exactly which MCP tools to use before continuing, including sourceFile cleanup guidance for deleted files with no linked IDs.

  Technical summary:
  - Add a pure enforcement-policy module with advisory, hard-block, skip, and checkpoint-passed decisions.
  - Route file-operation reminders through the policy and cover edited-file, deletion, non-authoritative, and aggregation cases with focused tests.

- 2ee60fc: OpenCode hard enforcement can now complete a plugin-owned checkpoint instead of relying on prompt guidance alone. Authoritative roots only pass when the exact dirty fingerprint has rendered hard guidance and the internal Kibi sync/check cycle succeeds; degraded authoritative roots fail closed with restoration guidance while non-authoritative roots continue to skip hard enforcement.

  Technical summary:
  - Add a hard Kibi checkpoint runner with scoped in-memory evidence, scheduler flush coordination, targeted-check validation, and 30-second timeout handling.
  - Cover pass, sync failure, check failure, timeout, degraded, non-authoritative, and fingerprint-isolation behavior in opencode scheduler tests.

### Patch Changes

- 882017f: OpenCode hard mode now surfaces a clear stop-state in the prompt when authoritative files are dirty and the Kibi checkpoint has not been satisfied. Agents see deterministic MCP-only recovery steps instead of advisory guidance, while non-authoritative workspaces continue without a hard block.

  Technical summary:
  - Add hard-gate prompt rendering with bounded affected paths and public MCP tool instructions.
  - Thread hard-mode file-operation policy results through the plugin prompt transform and preserve non-authoritative skip behavior.
  - Cover hard-block and no-block behavior in prompt and hook contract tests.

- 1ff797b: The kibi-opencode README now fully documents the three smart-enforcement modes so users can choose the right posture for their workflow. This repository's dogfood configuration has also switched to `hard` mode, which means authoritative roots and linked git worktrees will fail closed until the Kibi checkpoint passes.

  Technical summary:
  - Document `advisory`, `strict`, and `hard` modes in the Smart Enforcement section with authoritative-root and linked-worktree fail-closed semantics.
  - Update the config keys table to list `advisory`, `strict`, and `hard` as valid values for `guidance.smartEnforcement.mode`.
  - Update the Hook Policy section to clarify that enforcement is advisory by default with opt-in strict and hard modes available.
  - Change `.opencode/kibi.json` dogfood config from `mode: "advisory"` to `mode: "hard"`.

## 0.13.0

### Minor Changes

- ba9da28: Users now automatically receive rich, semantic briefs when they modify knowledge base entities through MCP tools. Instead of seeing only file names and timestamps, briefs now tell a clear story about what changed—like "Requirement AUTH-001 was superseded by AUTH-002"—making it easier to understand the impact of KB updates and track knowledge evolution across branches.
  - **kibi-mcp**: `kb_upsert` and `kb_delete` now write brief-pending markers to `.kb/briefs/pending/` on successful mutation.
  - **kibi-opencode**: Added idle handler that consumes pending markers, graph-narrative engine for inferring semantic stories, and enhanced brief generation with user-centric narratives (headline, domain changes, relationship changes). TUI delivery shows "Kibi Knowledge Update" toast.

### Patch Changes

- f8a3a88: This update introduces a split symbol coordinate workflow that separates logical symbol definitions from their physical source locations. Symbol coordinates are now managed in `documentation/symbol-coordinates.yaml`, which improves git diff readability and reduces merge conflicts when only line numbers change. The `kibi sync` command now supports a `--refresh-symbol-coordinates` flag to explicitly update these locations.
  - **kibi-cli**: Added `--refresh-symbol-coordinates` flag to `kibi sync` and updated pre-commit hooks to enforce coordinate staging.
  - **kibi-mcp**: Updated symbol resolution logic to read from the new split coordinate manifest.
  - **kibi-opencode**: Updated background sync behavior and documentation to support the split manifest workflow.
  - **kibi-vscode**: Updated the symbol resolver to consume the split `symbol-coordinates.yaml` file for navigation and hover features.

- Updated dependencies [f8a3a88]
- Updated dependencies [d783b67]
  - kibi-cli@0.11.0

## 0.12.1

### Patch Changes

- 0d998ad: **Behavior-changing source edits now require Kibi impact evidence before commit.**

  The `kibi check --staged` command now enforces a hard gate: behavior-changing source edits must be accompanied by staged Kibi impact evidence (KB entity documentation or refreshed `documentation/symbols.yaml`). This prevents commits that change behavior without updating the knowledge base.

  **New diagnostics:**
  - `kibi_impact_evidence_missing` — emitted when behavior source edits lack staged KB evidence
  - `symbols_manifest_stale` — emitted when source edits alter symbol coordinates but the staged manifest is missing or stale

  **What this means for users:**
  - If you change behavior-bearing source code, stage relevant KB entity markdown or refresh `documentation/symbols.yaml`
  - Test-only edits (`tests/`, `*.test.*`) and docs-only edits (`.md`) are exempt
  - The no-impact override is available only for classifier false positives, not genuine behavior changes

  **OpenCode guidance updated** to remind agents that Kibi impact evidence is required before completion/commit.

  **Technical changes:**
  - Added `packages/cli/src/traceability/evidence-model.ts` — typed Kibi impact evidence interfaces
  - Added `packages/cli/src/traceability/staged-diagnostics.ts` — `collectStagedKibiDiagnostics()` with stable diagnostic IDs
  - Added `packages/cli/src/traceability/staged-impact-contract.ts` — behavior classification and evidence parsing
  - Added `packages/cli/src/traceability/staged-symbols-manifest.ts` — stale manifest detection
  - Extended `packages/cli/src/commands/check.ts` staged path to evaluate impact evidence
  - Updated pre-commit hook comments and contributor docs

- 4557485: OpenCode users can now see which kibi-opencode version started because the startup toast includes the version when available. This helps confirm local dogfood or package wiring after upgrades, making it immediately obvious if an older version is still running.
  - Pass the kibi-opencode package version into startup notification config.
  - Append the version to the startup toast message when available.
  - Cover version-present and version-absent paths in startup notifier tests.

- Updated dependencies [0d998ad]
  - kibi-cli@0.10.1

## 0.12.0

### Minor Changes

- 5f715a5: Kibi now automatically respects your repository's `.gitignore` rules during knowledge base discovery. Files ignored by Git — as well as tool directories like `.sisyphus` and `.opencode` — are no longer treated as domain knowledge sources. This prevents draft and build artifacts from polluting your knowledge base.
  - Added documentation describing the repository ignore policy and hard-denied directories.
  - Clarified that Kibi honors repository `.gitignore`, nested `.gitignore`, and `.git/info/exclude` during `kb_autopilot_generate`, briefing generation, and discovery.
  - Documented that global Git excludes are not honored in v1, and that automatic cleanup of previously-discovered KB entities is out of scope for this release.
  - Integrated a note about ignore-aware file-event skipping in the OpenCode plugin README.

### Patch Changes

- Updated dependencies [5f715a5]
  - kibi-cli@0.10.0

## 0.11.1

### Patch Changes

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - kibi-cli@0.9.0

## 0.11.0

### Minor Changes

- 4746f3f: Briefs no longer surface internal task-tracking artifacts (such as `.sisyphus/boulder.json`) as if they were meaningful project knowledge. Notifications are now specific-or-silent: a toast only appears when the brief can say what changed and why it matters. Previously, any `.sisyphus/` file edit could trigger a brief with generic content and produce a vague "a brief is available" notification regardless of whether it contained real domain context.
  - `kibi-cli`: adds `isOperationalArtifactPath(pathLike)` helper, exported as `kibi-cli/operational-artifacts`, matching `.sisyphus/**` paths as operational task-tracking artifacts
  - `kibi-mcp`: filters operational artifact sources, entities, and citations before brief content is assembled so `.sisyphus/**` changes never appear in brief entities, citations, prompt blocks, or TLDRs
  - `kibi-opencode`: suppresses brief eligibility for operational-only source changes; adds specificity gate to toast delivery so generic/operational envelopes do not trigger notifications
  - `kibi-vscode`: applies same specific-or-silent semantics to VS Code brief watcher so generic/operational envelopes do not call `showInformationMessage`

### Patch Changes

- 2dd07e5: OpenCode bootstrap command support is now more reliable in fresh CI and Bun installations. The plugin can detect native `/init-kibi` command support when OpenCode installs the SDK as a transitive dependency of the plugin, preventing supported hosts from silently falling back to the namespaced MCP prompt.
  - Resolve `@opencode-ai/sdk` metadata from Bun's plugin-sibling dependency layout during native command capability detection.
  - Add regression coverage for the transitive SDK resolution path used by fresh installs.

- b62a9a8: OpenCode sessions are now more resilient to transient background failures and idle timeouts. The plugin automatically suppresses repetitive background sync attempts after a persistent failure is detected, while ensuring manual developer actions still trigger fresh attempts to recover.
  - Implement background sync suppression after latched operational failures to prevent log noise during idle periods.
  - Add diagnostic metadata to sync failure payloads for improved observability.
  - Ensure manual edits and tool executions bypass idle suppression to allow for graceful recovery.
  - Restore standard operational sync behavior once the workspace state is resolved.

- 2a00e15: Kibi discovery is now less noisy for broad agent queries. When agents send multi-intent natural-language searches, targeted domain-specific entities now rank above unrelated generic results. No-signal queries (containing only common stop words) return an empty result instead of arbitrary token-coverage matches. OpenCode agents are now guided to decompose broad queries into focused probes and follow up with exact `kb_query` lookups.
  - `kibi-cli`: Add stop-word filtering, hyphen normalization, plural normalization, and minimum-score threshold to `search-ranking.ts`; add synthetic regression corpus tests.
  - `kibi-mcp`: Add wrapper-level regression tests asserting improved ranking is preserved end-to-end.
  - `kibi-opencode`: Update injected agent guidance to instruct query decomposition with concrete examples.

- c06b245: Kibi brief toasts now show the specific entity-level knowledge base changes that triggered the notification (e.g. "Added requirement REQ-009", "Modified fact FACT-002") instead of a generic "Why it matters" message that always read the same. Toast and full brief now come from the same persisted reason data so the brief is always a deeper view of the same content surfaced by the toast. Automatic zero-change notifications are now suppressed — Kibi will not send a "Knowledge Update" toast or brief when no meaningful entity changes, validations, or briefing impacts occurred. The `kibi-brief` command is now available as a TUI alias to open the latest full brief without typing the full route.
  - Persist `deliveryReasons` model on brief envelopes to support unified rendering.
  - Consolidate toast and full brief content generation from a single source of truth.
  - Implement zero-change suppression logic in `generateIdleBrief` and `announceBriefTui` to eliminate redundant notifications.
  - Register `kibi-brief` TUI alias for direct access to the latest briefing output.

- Updated dependencies [4746f3f]
- Updated dependencies [7880675]
- Updated dependencies [2a00e15]
- Updated dependencies [8d8ebf6]
  - kibi-cli@0.8.0

## 0.10.0

### Minor Changes

- b9ef9a2: Add shared brief configuration defaults for automatic TUI delivery across Kibi clients. The CLI now reads and exposes brief config from `.kb/config.json` with sensible boolean defaults (all enabled), the OpenCode plugin delivers idle brief summaries via toast notification with automatic prompt append and auto-submit, and the VS Code extension gates notifications by the shared brief policy. This provides a unified, zero-config experience for teams using multiple Kibi clients.
- 736f675: Add the interactive cold-start bootstrap flow and its regression coverage so the public MCP surface, OpenCode prompt wiring, and extractor exports stay in sync.
- 3dd2c56: Document the native `/init-kibi` alias as a thin OpenCode UX wrapper over the existing MCP bootstrap workflow. When the plugin supports native command injection, `/init-kibi` is the canonical short alias; `/kibi:init-kibi:mcp` remains the namespaced fallback, and unsupported hosts fail closed with explicit guidance instead of pretending the alias exists.

### Patch Changes

- a1a198b: Add configurable idle-brief delay and retention policies in shared `.kb/config.json` (`briefs.tui.idleDelayMs` and `briefs.retention.*`). OpenCode now applies retention garbage collection after brief writes and prunes stale `.tui-seen` hashes for briefs that were deleted by retention.
- 699a482: Create append-only contract documentation and release metadata for the Kibi briefing schema-2.0 session-delta migration. This update introduces high-fidelity change tracking anchored to the session start, prioritized change narratives for MCP-cited entities, and deterministic filename-based brief selection for VS Code.
- efdacbc: Session-local baseline counts, semantic content-hash dedupe, compact promptBlock fallback, richer envelope fields, and VS Code popup-first UX. The OpenCode plugin now scopes audit deltas to the current session instead of cumulative branch totals, deduplicates briefs by normalized visible-content hash rather than briefId, and surfaces constraints, regression risks, and missing evidence in the envelope. The MCP server gracefully degrades the prompt block with compact truncation instead of returning empty content when over budget.
- 7bcd57e: Improve idle-brief delivery timing and deduplication across OpenCode TUI and VS Code channels. The OpenCode plugin now syncs before idle briefing, waits for the idle work burst to settle, handles sync-only KB changes, and persists TUI-seen brief hashes so delivered briefs do not replay after restart while VS Code can still receive unread brief files.
- 3aad975: Document render-first idle briefing behavior and mark deprecated config keys. The OpenCode and VS Code READMEs now reflect the shift from notification-based delivery to render-first briefings. Several legacy configuration knobs (`briefs.tui.toast`, `briefs.tui.appendPrompt`, `ux.briefs.autoSubmit`) are now marked as deprecated/no-op for idle rendering while remaining parseable for compatibility. Shared channel gating in `.kb/config.json` remains the authoritative source of truth.
- 4000488: Improve briefing reliability for programmatic file edits by adding session-delta reconciliation. The plugin now detects risky edits via both the `file.edited` event fast-path and a prompt-cycle fallback that reconciles the current session scope before building guidance. This ensures briefings are available even when programmatic Edit/Write tools bypass the host event bus.
- 4fe5c7e: Fix OpenCode toast delivery and structured logging behavior:
  - Remove raw HTTP `fetch()` fallback to `/tui/show-toast` and all associated `[KIBI-TRACE]` console.error noise from the toast transport path.
  - Repair `sendToast()` to use the official OpenCode SDK contract: prefers legacy `client.tui.toast(payload)` when available, otherwise uses `client.tui.showToast({ body: payload })`.
  - Add discriminated `SendToastResult` union (`delivered`, `unavailable`, `failed`) for explicit, testable toast outcomes.
  - Fix `makeToastClient()` to preserve bound TUI methods (`toast` and `showToast`) so `this` context is not lost.
  - Synchronize logger contract: `info()` and `warn()` remain terminal-silent even when `client.app.log()` rejects; `error()` emits exactly one prefixed `console.error` without secondary spam from structured log rejection.
  - Update startup notifier to log truthful structured outcomes (`startup toast delivered`, `startup toast unavailable`, `startup toast delivery failed`) instead of `result: String(undefined)`.
  - Remove `serverUrl` parameter from toast call chains and `PluginInput` interface.
  - Add regression coverage at unit level (`packages/opencode/tests/toast.test.ts`) and built-artifact level (`documentation/tests/e2e/opencode-plugin-local.test.ts`).
  - Update README and DEV.md to document the repaired toast and logging contracts.

- Improve user-facing briefing delivery to emphasize domain-impact prose over operator metadata. This removes low-value sections (session/unread/next-step style cues), introduces consistent narrative sections (what changed, why it matters, project knowledge impact), and updates TUI/VSCode rendering to keep interpretation notes descriptive rather than directive.
- Updated dependencies [b9ef9a2]
- Updated dependencies [7ed9f0c]
- Updated dependencies [a1a198b]
- Updated dependencies [736f675]
  - kibi-cli@0.7.0

## 0.9.0

### Minor Changes

- 2bd0804: Kibi can now generate citation-backed start-task briefings through MCP with `kb_briefing_generate`, making it easier for agents to begin risky work from source-linked project context.

  OpenCode now surfaces that workflow through `/brief-kibi`, so teams can trigger the same Kibi briefing path directly from the editor before acting.

- f9258c6: OpenCode now auto-fetches Kibi briefings from the event path when authoritative risky edits are detected. Ready-state briefings appear in a toast notification and inside the agent guidance block (headed `🧠 **Kibi briefing available**`). The `/brief-kibi` manual command remains available as a fallback.

## 0.8.0

### Minor Changes

- Kibi can now generate citation-backed start-task briefings through MCP with `kb_briefing_generate`, making it easier for agents to begin risky work from source-linked project context.

  OpenCode now surfaces that workflow through `/brief-kibi`, so teams can trigger the same Kibi briefing path directly from the editor before acting.

## 0.7.2

### Patch Changes

- 2066a48: Add init-kibi autopilot generation workflow
  - New MCP tool `kb_autopilot_generate` for read-only candidate generation
  - Activation-state classification and source discovery helpers
  - Deterministic candidate generation for Kibi docs and symbol manifests
  - Conservative generic markdown heuristics for ADR/REQ/FACT candidates
  - Dedupe logic and payoff summary reporting
  - Aligned OpenCode prompt guidance with activation workflow

## 0.7.1

### Patch Changes

- 0ec1cb1: Realign release metadata with the traceability schema update so all publishable packages carry the same patch release notes.
- 4a74281: Enable `noUncheckedIndexedAccess` incrementally across the source packages and add explicit guards where CLI parsing and traceability helpers read indexed values.
- 0ec1cb1: fix(opencode): respect absolute configured KB doc roots in bootstrap detection
  - Treat absolute `paths.*` entries in `.kb/config.json` as authoritative when checking whether a workspace is bootstrapped.
  - Add a regression test covering healthy absolute custom doc roots while preserving the existing missing-target bootstrap warning.

- 0ec1cb1: fix(cli): restore prolog codec exports
  - Regenerate the checked-in `src/prolog/codec.js` artifact so `toPrologString` and `toPrologAtom` are available as named exports at runtime, fixing CLI traceability test imports.

- de5dbaf: Enable `exactOptionalPropertyTypes` across source packages and tighten optional property handling in exported type surfaces.

## 0.7.0

### Minor Changes

- Prepare fresh minor release line for schema and traceability alignment

  This release includes the completed traceability schema realignment work,
  ensuring proper symbol-to-requirement linking, staged traceability checks,
  and the updated release automation model.

## 0.6.1

### Patch Changes

- 6cdf9f5: Realign release metadata with the traceability schema update so all publishable packages carry the same patch release notes.
- d344f57: fix(opencode): respect absolute configured KB doc roots in bootstrap detection
  - Treat absolute `paths.*` entries in `.kb/config.json` as authoritative when checking whether a workspace is bootstrapped.
  - Add a regression test covering healthy absolute custom doc roots while preserving the existing missing-target bootstrap warning.

  fix(cli): restore prolog codec exports
  - Regenerate the checked-in `src/prolog/codec.js` artifact so `toPrologString` and `toPrologAtom` are available as named exports at runtime, fixing CLI traceability test imports.

## 0.6.0

### Minor Changes

- 0c2c1e7: feat(traceability): document comment-free test workflow with validation parity
  - Add relationship-first traceability guidance: prefer split semantics with `implements` for production ownership, `covered_by` for production coverage, and `executable_for` plus `verified_by`/`validates` for test identity and verification instead of relying only on inline `// implements REQ-xxx` comments
  - Document staged symbol traceability enforcement with both workflow paths: relationship-based (preferred) and comment-based (optional/backward-compatible)
  - Synchronize guidance across AGENTS.md, CLI reference, and LLM rules with the implemented policy
  - Staged enforcement now supports explicit KB relationships in addition to inline comments
  - Document scope boundary: automatic extraction of framework-specific `test()` or `it()` callbacks is out of scope for staged check

## 0.5.4

### Patch Changes

- c144ac2: Fix false bootstrap warnings for configured repos and add packed-artifact verification

  This release fixes the false "workspace needs Kibi bootstrap" warning that appeared for workspaces already configured with `.kb/config.json` pointing at relocated `kibi-docs/*` paths.

  **Bug fix:**
  - The `checkWorkspaceHealth` function now correctly reads `.kb/config.json` to determine expected directory paths, instead of using hardcoded `documentation/*` paths that caused false positives for relocated documentation setups.

  **Prevention:**
  - Added packed-artifact regression tests (`documentation/tests/e2e/packed/opencode-bootstrap-paths.test.ts`) that verify healthy relocated paths don't emit warnings and missing targets still emit exactly one real warning.
  - Added release-gate step in `.github/workflows/publish.yml` to validate the actual npm tarball behavior before publishing, preventing future source/dist/tarball drift.
  - Updated `test:e2e:local` to rebuild `packages/opencode/dist` before running tests, ensuring dogfood always uses fresh builds.

  **Troubleshooting:**
  - Added documentation for cache recovery in `docs/troubleshooting.md` and `packages/opencode/README.md`.
  - Users experiencing this issue should clear the stale plugin cache: `rm -rf "$HOME/.cache/opencode/node_modules/kibi-opencode" "$HOME/.cache/opencode/bun.lock"`

- Add source-linked micro-briefs and complete targeted-check routing for traceability and fact edits.
  - Source-linked guidance: when 1-3 concrete requirement links exist in `documentation/symbols.yaml`, risky code edits now prepend `- Existing Kibi links: REQ-...` to the contextual guidance block.
  - Targeted validation routing: `traceability_candidate` code edits schedule `symbol-traceability`, and fact KB-doc edits include `strict-fact-shape` alongside the standard structural checks.
  - Keeps the plugin advisory-only; all enforcement remains non-blocking in the editor.

- 49fcad9: Harden OpenCode smart enforcement with posture-aware guidance, deterministic risk routing, structured observability, and an explicit advisory-vs-hook boundary.
  - `kibi-opencode`: adds repo-posture detection, risky-edit classification, smart-enforcement cache/config, posture-aware prompt injection, effective-mode gating, single-block prompt budget, prompt-visible completion reminders, runtime maintenance overlay, selective event routing, and structured smart-enforcement logs.
  - `kibi-cli`: documents and tests hooks as the hard enforcement boundary while preserving branch/post-merge refresh behavior.
  - `kibi-mcp`: enriches diagnostic usage fields so rollout telemetry remains queryable without changing the public MCP surface.

## 0.5.3

### Patch Changes

- 6df5858: Fix workspace health check to honor configured Kibi sync and documentation paths from `.kb/config.json`, preventing false bootstrap warnings when documentation directories have been relocated.
- 051bdc3: Quieter terminal behavior and logging correctness improvements:
  - Normal-operation logs (`info`/`warn`) now route through structured `client.app.log()` instead of `console.log`/`console.warn`, silenced when no host client is available.
  - Error-class events (bootstrap-needed, sync/check failure, hook/init failure) remain visible in terminal via `console.error`.
  - All `client.app.log()` calls are now fire-and-forget with `.catch(console.error)` to prevent unhandled Promise rejections.
  - `PluginClient` interface is now exported so TypeScript declaration emit succeeds when `declaration: true`.
  - Logger client is reset at the start of each plugin invocation to prevent client state leaking across multiple in-process instantiations.
  - `system.transform` hook now appends only the guidance block to `output.system`, avoiding duplication of prior prompt entries.

## 0.5.2

### Patch Changes

- 7bd2adf: Internal code quality improvements and refactoring.
  - Deduplicate `splitTopLevel` into single canonical function in `codec.ts`.
  - Deduplicate `Violation`, `ChecksConfig`, and rule definitions between CLI and MCP.
  - Extract `safeCleanupProlog` helper to eliminate duplicated teardown patterns.
  - Replace `process.exit()` with return values in CLI command handlers.
  - Remove dead code (`target-resolver.ts`), annotate empty catch blocks, remove unreachable code paths.
  - Add `toPrologString` helper, `parseViolationRows`, export `splitTopLevelGeneral` from codec.
  - Clean narration comments across all packages.

- 7bd2adf: Add typed fact schema, semantic contradiction model, and discovery bundle tools.
  - **Typed facts**: New `fact_kind` field (subject, property_value, observation, meta) with schema validation, preserved through CLI/MCP sync and query round-trips.
  - **Discovery bundle**: `kb_search`, `kb_find_gaps`, `kb_coverage`, `kb_graph` tools across MCP and CLI. Richer `kb_check` summaries and improved diagnostic usage logging.
  - **Agent guidance**: Updated to prefer discovery-first workflows (`kb_search` → `kb_query`), MCP-only policy aligned with ADR-016 thin-bridge architecture.
  - **Strict-fact validation**: Append-only requirement supersession and migration guidance for strict fact adoption.

## Unreleased

### Patch Changes

- Clarify MCP-only agent guidance policy per ADR-016 thin-bridge behavior
  - README now describes agent-visible guidance as public MCP tools and sanctioned slash commands
  - Internal maintenance uses background sync operations; agents do NOT run sync commands directly
  - Architecture section emphasizes thin-bridge separation: agents use MCP tools while internal processes handle sync
  - Wording consistently reflects that all agent interaction occurs via MCP surface, not CLI

## 0.5.0

### Minor Changes

- Add durable knowledge comment detection for JS/TS and Python
  - New `comment-analysis.ts` module detects long durable-knowledge comments in code files
  - Supports JavaScript/TypeScript (`//`, `/* */`, `/** */`) and Python (`#` blocks, true docstrings)
  - Automatically classifies comments as FACT, ADR, REQ, SCEN, or TEST using knowledge classifier
  - Injects specific routing guidance based on classification type
  - Tracks seen comments by fingerprint to avoid repeated guidance
  - Adds `.py` to recognized code file extensions
  - Implements REQ-opencode-comment-routing with comprehensive test coverage

### Patch Changes

- Add must-priority-aware targeted validation for requirement edits
  - Requirement files with `priority: must` now get elevated validation checks
  - Must-priority edits trigger: `kibi check --rules required-fields,no-dangling-refs,must-priority-coverage`
  - Other KB-document edits keep standard checks: `required-fields,no-dangling-refs`
  - Adds `requirement-doc.ts` helper module for safe frontmatter parsing
  - Falls back gracefully on malformed or missing frontmatter
  - Implements REQ-opencode-kibi-plugin-v1: must-priority coverage validation

## 0.4.2

### Patch Changes

- 6e9e15c: Import plain string Markdown frontmatter `links` as generic `relates_to`
  relationships during `kibi sync`, and fix `kibi query --relationships` so it
  returns outgoing relationships reliably. Also fix `kibi-opencode` tarball ESM
  imports and self-contained plugin typings so packed installs can build and load
  the plugin and helper subpath exports in Node.
- dabf1af: Document the repo-local dogfood workflow, make the local MCP startup path resolve from nested working directories, and lock the local MCP/plugin wiring with tests.

## 0.4.1

### Patch Changes

- 1552f46: Fix plugin loader compatibility: root entrypoint now exports only plugin function to match OpenCode loader contract. Runtime helpers (config, prompt, scheduler, file-filter) moved to subpath exports (`./config`, `./prompt`, `./scheduler`, `./file-filter`). Fixes issue #82.

  ### Package entrypoint
  - Remove named exports `config`, `fileFilter`, `createSyncScheduler`, `injectPrompt`, `SENTINEL` from root
  - Keep only `default` export (plugin factory) and type-only exports

  ### Subpath exports
  - Add `./config` for config helpers (loadConfig, DEFAULTS, isPluginEnabled)
  - Add `./prompt` for prompt helpers (injectPrompt, buildPrompt, SENTINEL)
  - Add `./scheduler` for sync scheduler (createSyncScheduler, types)
  - Add `./file-filter` for file filtering (shouldHandleFile)

  ### Tests
  - Update packed e2e test to verify loader-safe root exports and test subpath access
  - Update local e2e test with same loader-safety verification
  - Tests now fail if any root export is a function (would be invoked by OpenCode)

  ### Documentation
  - Fix README example: use `"plugin"` instead of `"plugins"` key

  ### Notes
  - OpenCode loader imports module and iterates all exports, calling each as `fn(input)`.
  - Only functions exported from root are called; helper objects/constants now isolated to subpaths.

## 0.4.0

### Minor Changes

- Add dynamic contextual prompt guidance based on edit type and workspace state.
- Add path-kind classifier for detecting code, requirement, KB doc, and .kb edits.
- Add workspace health detector for bootstrap nudges.
- Emit loud warnings when agents attempt manual .kb/\*\* edits (gated on `guidance.warnOnKbEdits`).
- Add targeted validation checks for requirement completeness and traceability (gated on `guidance.targetedChecks.enabled`).
- Add session tracking with configurable periodic summaries (`guidance.sessionSummary`).
- Add `/init-kibi` advertisement to injected guidance.
- Update REQ-opencode-kibi-plugin-v1 to include enforcement features.
- Add SCEN-opencode-enforcement for enforcement workflow.
- Update TEST-opencode-kibi-plugin-v1 to cover enforcement features.

### Patch Changes

- All guidance config toggles now respected: `guidance.warnOnKbEdits`, `guidance.targetedChecks.enabled`, `guidance.sessionSummary.enabled/logIntervalMs`.
- Requirement lint path resolution now handles relative paths from worktree.

## 0.3.0

### Minor Changes

- Refreshed injected guidance to be concise and public-tool-only (removes trailing whitespace, consolidates traceability instructions).
- Updated hook policy documentation per ADR-016.
- Added hook-contract.test.ts to validate prompt injection and hook registration behavior.

## 0.2.0

### Minor Changes

- 9afc60f: Add kibi-opencode package for OpenCode integration
  - New packages/opencode package published as kibi-opencode
  - Prompt guidance injection with sentinel-based dedupe
  - Debounced single-flight sync scheduler
  - File filtering using Kibi sync semantics
  - Plugin config with global/project precedence
  - Non-blocking UX with logging
  - Unit tests for config, file-filter, scheduler, prompt, nonblocking
  - Packed e2e tests for local and npm loading
  - README with installation, configuration, and disablement docs

## 0.1.0

### Minor Changes

- Initial public release of the OpenCode plugin package.
- Adds prompt guidance injection with sentinel-based dedupe.
- Adds debounced single-flight `kibi sync` scheduling.
- Adds file filtering aligned with Kibi sync semantics.
- Adds plugin config with global/project precedence.
- Adds non-blocking UX with structured logging and test coverage.

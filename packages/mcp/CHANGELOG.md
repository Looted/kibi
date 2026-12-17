# kibi-mcp

## 3.32.0

### Minor Changes

- 1eed363: **Requirements record what they rest on.** A requirement can list the assumptions it depends on in `rests_on`, they carry over when it is superseded, and search and hooks show them. Run `kibi migrate` to move to KB schema 21.

  A requirement can now record what it rests on. `rests_on` (KB schema 21; `restsOn` in `kb_record`) lists each assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Assumptions now survive a replacement: a requirement that supersedes others keeps their assumptions unless its write sets `rests_on`, and when such a write leaves one out, `kb_upsert` warns and names it. A reason that reads like a stopgap, written with nothing in `rests_on`, gets a note that the assumption belongs there.

  `kb_search` cards add a `rests on:` line for a current requirement, the search answer lists `restsOn` with each governing requirement, and the hooks' requirement rows name what a requirement rests on. A cut reason or decision excerpt now keeps its closing sentence after the opening sentences that fit, within the same limit, because a reason often ends on what it depends on.

  A commit that restates a requirement's statement now counts as the change the requirement records, so the requirement is no longer shown in doubt because of the commit that changed its code and restated it. The read hooks now head their rows "Kibi requirements linked to the code in view:" and remind once per session that these are the rules of the code in view, not every rule of the task.

  Run `kibi migrate` to move a knowledge base to schema 21; nothing is rewritten. Kibi releases before schema 21 drop `rests_on` when they rewrite a requirement, so everyone on a project needs this release or later.

### Patch Changes

- b0b6f6c: **Refused `kibi branch restore` and `kibi branch migrate` calls are typed rejections.** An invalid branch name, an existing target store, a missing quarantined or legacy store, a store identity that does not match, a `--to` that is not the active branch, an unsupported migration and a missing or wrong approval hash keep their messages and now carry the codes `INVALID_BRANCH_NAME`, `BRANCH_STORE_EXISTS`, `BRANCH_STORE_NOT_FOUND`, `BRANCH_IDENTITY_MISMATCH`, `BRANCH_MIGRATION_UNSUPPORTED` and `BRANCH_MIGRATION_APPROVAL`. Anonymous telemetry counts them as `rejected` answers instead of crashes.
- da43f51: **`kibi check --changed` is faster on large knowledge bases.** The staged symbol rules no longer load every symbol record of the project into their scratch store, only the symbols the change touches (and what they link to), the evidence floor skips copying the store when none of the changed requirements can be in it, and a YAML document that several rules read is parsed once. On Kibi's own knowledge base (about 4,500 symbols, 4-core Linux machine), a check after adding a firm-edit receipt went from 19.2 s to 13.4 s and a check after a code edit from 20–26 s to 17–20 s. Findings are unchanged: the output is byte-identical to before.

  The scratch store for the staged symbol rules starts with every entity that is not a symbol and takes the changed symbols once the check knows them (`symbolProjection`); no rule walks from one symbol to another, and symbols named by another entity's relationship, or by a projected symbol's own, are always included. The first projection into a fresh store no longer retracts relationships that cannot exist. The evidence floor copies the synced store only when `sync-cache.json` names a document for a changed requirement, a pending source exists, the change deletes or renames an entity document, or the cache cannot be read. `loadYamlMemo` memoizes parses of texts over 2 KB by content, bounded to 32 MB of source text, and hands each caller its own copy.

- 65f89bd: **`kb_check` answers a repeated call 20 to 25% faster.** On an onboarded 180-requirement KB (a 2,500-file TypeScript repository, project level `remember`, MCP over stdio) an unscoped `kb_check` after the first one took 1.20 s before and 0.89 s now (median of 3), and a `sourceFiles` check 1.04 s before and 0.83 s now; the first call of a session, which parses the repository's sources, went from 2.73 s to 2.27 s. The findings, quality diagnostics and plan are byte-identical.

  Three pieces of work are no longer repeated. The check read and hashed every file of the working tree twice per call (once for the proof snapshot, once for the status plan); it now reads them once. At the `remember` level the check computed the coverage-depth review of every requirement, queried the proof receipts for it and then dropped the findings; it now leaves them out (a check with `maxDiagnostics` still computes them, because the cap counts them, and at the `test` level they are listed as before). The subject-duplicate rule compared every pair of subjects by tokenizing both again; each subject is now tokenized once, which saves about 95 ms per call on that KB.

  Technical summary: `withCallScopedSnapshot` (new, `operations/call-scoped-snapshot.ts`) memoizes `context.git.workspaceSnapshot` per workspace root for one `executeCheck` and forgets a failed read; `collectFullKbQualityDiagnostics` takes `omitCoverageDepth`, which `executeCheck` sets at the `remember` level and which is ignored when `maxDiagnostics` is set; `subjectDuplicatePairs` derives a profile (key words, segments, compared words) per subject and `subjectSimilarity` answers through the same profile function. `kb_check` with `changed: true` is unchanged.

- 44e0874: **Crash reports keep their fingerprint under the @getkibi scope.** Anonymous crash reports from an installed release name the Kibi file and function where the crash happened again, so the same crash groups into one report across the package rename. Frames under `node_modules/@getkibi/<name>/` now report under the same `kibi-<name>` label as source checkouts and the legacy unscoped `node_modules/kibi-<name>/` shims, on POSIX and Windows paths alike. Before this, every crash from an installed `@getkibi` package was reported without a frame or fingerprint.
- e4e1520: **Removing a relationship that does not exist says so.** The refusal reads "Relationship does not exist" instead of "Failed to inspect … Query failed".
- 4973d20: **The firm-edit note states the history of the edited lines when its requirement is not in doubt, asks the agent to check with the person first, and `holds` there needs the person's reply to that question.** When the edited code last changed before a firm requirement was recorded and nothing has touched the file since, the note says so.

  After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the commit that introduced the current behaviour of the edited symbol's lines (short id, subject and date; the file's commits when the lines are unknown) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line says the current behaviour predates the record and was made by that commit, and that before any edit that changes it the agent must ask the person, naming the commit and what it does; the request that prompted the edit does not settle it. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.

  `kb_review_firm_edit` now refuses a `holds` review in that case unless it carries `conflictQuestion`, the exact question put to the person, which must name the commit the note gave (the commit for the edited lines, or the file's last commit when the lines have no history), and `requestQuote` is the person's reply to it: a missing question, a question that does not name the commit, an empty reply, or a reply that is the question or part of it is refused, with a message telling the agent to ask the person, naming the commit and what it does. The request that prompted the edit no longer counts as the person's words there. The question is stored beside the reply in the confirmed contradiction. Where the code changed after the requirement was recorded, or Git has no history for the file, `holds` is unchanged. The tool schema, the `kibi review-firm-edit` input, the history line and the decisions skill name the new field.

  That commit is chosen among the newest twenty that touched the lines: commits that only reformat (the same lines once whitespace, quote style, trailing commas and semicolons are ignored, a reordering, or comments only) are skipped, and the newest remaining one whose changed lines share a term with the requirement's statement is cited, else the newest remaining one, else the last commit. When the last commit that touched the lines is a different one, the line adds `(last touched by <id> "<subject>", formatting or another change)`, and a `holds` question must name one of those two commits.

  `kb_review_firm_edit` looks the edited symbol up in HEAD before it reads that history: the lines of the working tree are not the lines Git follows, so an edit that added or removed lines above or inside the symbol made the check read other code, and it named a different commit from the note. A `holds` question that names the commit the note cited is accepted again; the refusal names only the commits of the symbol's lines, and the file's commits only when the lines have no history.

  That lookup also finds a module-private top-level function, class or `const`/`let` binding in HEAD's text, and failing that uses the span the knowledge index stores for the symbol, so a symbol that is not exported no longer falls back to the file's commits.

  The same lookup runs when the review is sent before any edit, so a module-private function whose file equals HEAD is judged by its own lines too.

- 4dc2160: **The first write's fields are in the first message.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now give the input of `kb_record` and of a new requirement's `kb_upsert` in one line each, so an agent that sees tools by name only no longer has to load a skill (or fail a call) to learn the shape. Run `kibi init` again to refresh the AGENTS.md section.

  Technical summary: `operationInputShapeLines` (`cli/src/public/operations/input-shapes.ts`, exported through `@getkibi/runtime`) renders both lines from the operation specs' `businessInputSchema`, so a field added to or removed from the schema changes the line (a pick that names a field the schema lacks throws). `serverInstructions` appends the lines after the tool overview, and `agentInstructionsFor` writes them as `- Input:` bullets after the rules. The session brief is unchanged: at 899 characters it is at its 900-character cap.

- 5b46a2e: **The first message gives `kb_upsert`'s relationship fields too.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now carry a third input line, `kb_upsert {type, id, properties, relationships: [{from, to, type: ...}]}` (the entity write that carries the links), so an agent that sees tools by name only knows which fields a relationship takes and which types exist before its first link. Run `kibi init` again to refresh the AGENTS.md section.

  Technical summary: `operationInputShapeLines` renders the line from the `relationships` item of kb_upsert's `businessInputSchema` (a field the schema lacks throws, as for the other two lines); `serverInstructions` and `agentInstructionsFor` already print every line it returns.

- ac85dc5: **Read and search hooks name the rules of code the lines in view call.** A handler that calls a function a requirement is linked to now gets that requirement's row too, in the hooks of every host, even though the function is defined in another file.

  The row reads `- REQ-x: title — via assertWithinRefundQuota (quota.ts); why: <first sentence of the reason>`. It is shown once per session, within the same per-event row cap and the session's row cap as the other rows. A requirement linked only to a setting is named too when the code in view reads one of the setting's object keys (six characters or more) as an identifier or through a property chain such as `config.orders.limits.maxRefundsPerDay`; the row then reads `via maxRefundsPerDay (orders.ts)`. Hooks still never search the store by text: only names that equal an indexed symbol of another file count.

  Technical summary: `config-settings.ts` holds the configuration-file predicate and the setting-key reader that `kb_record` and `kb_upsert` share with the hooks; `resolveReadViews` scans the identifiers on the lines in view (the matched lines of a search, the range of a ranged read, or the whole file) and attaches the symbols with current requirements they name as `ReadView.called`; `readContext` adds their rows after the in-view and busy-file rows. Identifiers under four characters, symbols the viewed file defines, and names defined in more than one file are skipped, at most eight symbols are taken per file, and a file with no linked symbol of its own is now a view when it calls one. A search that qualifies too many requirements stays silent, called rows included.

  Called rows use a compact form so that they fit one event beside a long row of code in view: the firmness marker drops the doubt detail (`[firm, in doubt]`; the full text stays on the in-view rows and in `kb_query`), the title is short, and the reason is cut to an even share of what the event has left. A row that still does not fit is skipped and the next one is tried. They are tried setting keys the lines in view read first, then functions those lines call, then whole-file references; inside a group firm first, then the requirement whose title shares more words with the name, then the symbol shared by fewer requirements, then by id.

  A function counts only when the lines in view call it (`name(` or `.name(`), not when they merely mention it, and type shapes, schemas and names ending in `Schema`, `Type`, `Props` or `Dto` never name a row. A configuration object usually implements several unrelated requirements, so a setting key is attached to a requirement only when the two are each other's best match by shared name words (camelCase and snake_case split, plurals made singular, at least two words, ties kept): the key's best requirement, and the requirement's best of all the keys of its configuration object, whether the lines in view read them or not, on every path (ranged read, whole file, search matches). A requirement already shown for the code in view is not repeated as a called row.

- 987e23a: **Kibi's tools are listed even when the host sends no workspace.** A globally installed Antigravity plugin starts its MCP launcher outside any project, and a client that sends no MCP roots left the launcher with no workspace, so it listed no tools and the agent fell back to the CLI. Now the launcher starts a `kibi-mcp` with no workspace of its own (`KIBI_MCP_NO_WORKSPACE=1`): it lists Kibi's tools, runs each call in the workspace named by that call's `workspaceRoot`, and answers a call that names none with an error that asks for `workspaceRoot`. A client that sends roots, or a working directory inside a Kibi project, attaches as before.

  Technical summary: `serveDeferred` (`antigravity/bin/mcp-launcher.cjs`) starts the workspace-less child, resolved from the plugin directory then PATH, instead of going silent when the client declares no roots, roots/list times out, or no root owns a project; it stays silent only when no `kibi-mcp` can be started. `WorkspaceRouter` (`mcp/src/server/workspace-router.ts`) gains an unattached mode that routes every call through its child pool and returns a refusal (`isError`) instead of answering from another workspace.

- c5dff8e: **Every legacy branch-storage refusal names a command that works.** `kibi sync`, `init`, `branch ensure`, upsert, delete, `kb_apply_plan` and the CLI and MCP session notices told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses for lack of the approval hash. They now name the preview command and say to add `--apply --approval-hash <hash>`.

  **`kibi migrate --yes` on a legacy branch-storage layout names commands that work.** The refusal told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses in turn because it needs the approval hash of its preview. It now names the preview command, the `--apply --approval-hash <hash>` form, and the `kibi migrate` plan with `kibi migrate --apply-safe <hash>`, which moves the store, drops the old `.kb/` ignore line and migrates the schema in one step.

  Technical summary: `resolveMigrationBranch` in `cli/src/commands/migrate.ts` words the refusal for the same-identity legacy storage move; the other refusals are worded in `sync.ts`, `init.ts`, `branch.ts`, `operations/mutation`, `apply-plan.ts`, `cli-runtime.ts` and `mcp/src/runtime/mcp-runtime.ts`.

- d53f8ba: **A firm requirement now comes with the other rules on its code path.** `kb_query`, `kb_search` (when its first result is a firm requirement) and `kb_review_firm_edit` list up to five other current requirements linked to the same code path, each with its reason, and ask that one question to the person name every one the change touches. Nothing is added when there are none.

  The code path is the file the firm requirement's symbols are in, plus the symbols its code calls and the settings it reads. The rows are ranked as the read hooks rank theirs, the listing stays within 1,500 characters, and the result carries it as `otherRules` plus an `ask_person` entry in `nextActions`. The session brief, the `kibi-usage` and `kibi-decisions` skills and the Antigravity rules say that a question names every recorded rule the change touches.

  Technical summary: `otherRulesOnCodePath` in `read-context.ts` reuses the whole-file and called-symbol candidates of the read rows; `readEntitySummary` takes `{ doubt: false }` to skip Git reads for the listed rows, and `workspaceKnowledgeIndex` shares the manifest index with `linkedCodeOf`. The envelope lifts `nextActions` of `kb_query` and `kb_review_firm_edit` as it does for `kb_search`.

  A requirement linked only to a setting the code reads counts too: a setting read by the firm requirement's own symbols is listed first (source `setting`), one read elsewhere in the same files comes after the rest. `kibi query <type> --id <id>` prints the same `otherRules` and `nextActions` as `kb_query`: as a JSON object with `entities`, `otherRules` and `nextActions` when there are other rules, a listing after the table otherwise.

- e4e1520: **`plannedFacts` keep their `document`.** `kb_upsert` and `kb_supersede` now write the `document` of each planned fact instead of dropping it.
- 64a64a5: **A `why` or `dropsReason` sent inside `properties` of `kb_upsert` is refused as misplaced.** `kb_upsert` used to report such a reason as missing when it superseded a requirement (the reason was sent, only in the wrong place) and as an unknown property otherwise. The refusal now says that `why` and `dropsReason` belong at the top level of the input, not in `properties`, and shows the same input with the field moved. This check runs before the supersede-reason rule. `kb_record` reads the field from `properties` instead (see its own entry).
- 408262f: **`kb_record` reads the common near-miss shapes, and a rejected write says how to retry.** `kb_record` now accepts `code` as one object or as `"file#symbol"` or `"file:symbol"` strings (a code entry that names only a file is rejected with a placeholder listing the file's declarations, never linked to a declaration Kibi picked), `origin.ref` for `quote` and `rationale` for `why`, and ignores `type`, `title` and `tags`; the result shows `normalizedInput` and `aliasesApplied`. A statement a current requirement already has returns that requirement and writes nothing; what the call carried beyond it (a human `saidBy` or `quote`, another reason, code or a test not linked to it) is listed as `notRecorded`, with the `kb_upsert` that records it or the question for a firm change. A rejected `kb_record`, `kb_upsert` or `kb_review_firm_edit` lists every failing field and carries a retry input in `nextActions`, with a named placeholder for each value only the caller can give, and `kb_record` and `kb_upsert` return `nextActions` once instead of up to three times.

  Technical summary: `normalizeRecordInput` in `operations/mutation/record-input.ts` runs before validation on the MCP and CLI JSON routes through the new `inputRecovery` hook on `OperationSpec`; the advertised schema is unchanged apart from an optional `code[].symbol`. `RetryAction` rides on `InputError` and `KbRejection`. A `kb_record` that now returns `already_recorded` or is rejected for `saidBy` `user` without a `quote` used to write or fail later.

- e4e1520: **`kb_record` reads a reason sent inside `properties`.** `why` and `dropsReason` found in `properties` are moved to the top level and listed in `aliasesApplied`, instead of the record being refused as missing its reason. `kb_upsert` still refuses them as misplaced, and the "Corrected input" it shows is now the input as sent, with the field moved in the retry.
- d30e88f: **The `kb_record` line in the session instructions says what `test` takes.** `test` is shown as `TEST-id`, so an agent that never opens the full schema passes a TEST entity id instead of a file path. The gloss comes from the operation schema, and the field description says the same.
- d53f8ba: **Renaming code no longer puts a firm requirement in doubt.** A commit that only renames identifiers in the code that implements a firm requirement, such as a function, a constant or a helper it calls, is no longer shown as a reason to doubt the requirement. Earlier or later commits that do change the code still count.

  A rename counts as only a rename when the commit's changed lines in the implementing code are identical once each old name is written as its new name. A commit that renames and also changes anything else still puts the requirement in doubt.

  Technical summary: `codeChangedAfterRecord` in `code-drift.ts` reads the files the commit touched before and after it and pairs old and new names with `detectNameRenames`, which moved from the CLI's `traceability` folder to `@getkibi/agent-core/declaration-names` so the hooks and the symbol-link rename detection share it. Renames of declarations in other files the commit touches are paired too, so a call to a renamed helper is covered; `renameWords` writes all renames at once.

  A function that calls helpers renamed in the same commit is paired with its own new name as well, so renaming an outer function and the helpers it calls together is still only a rename.

- 9a71fdb: **The session brief and the Kibi skills tell an agent to record the condition itself in `restsOn`.** A rule a person makes conditional ("for now", "until ...", "since ...") now has its `restsOn` entry hold what must stay true for the rule to hold, in their words (for example "every customer has under 200 records"), not the cue words, which only show that a condition was stated. The `kibi-usage` and `kibi-decisions` skills, the session brief and the `rests_on` field descriptions say so.
- 2c6c1ec: **`kb_search` leads with what governs, cuts what merely relates before it, and shows a reason whole up to 1,200 characters, a longer cut marked.** The answer layer is now the first key of the result (CLI JSON and MCP `structuredContent`), ahead of the ranked cards and `queryAnalysis`; inside it `governing` comes first and each requirement opens with its `id`, `title`, `statement` and `why`, with the evidence, look-alike rows and notes after. When an answer must shrink to its 16 KB budget, Kibi now removes look-alike (`ungoverned`) and superseded (`notGoverning`) rows first, then observations, ADR excerpts, and each governing requirement's tests, scenarios, exceptions and extra facts; a governing requirement's id, title, statement and reason go last and only when they alone exceed the budget (it used to drop whole governing requirements, the least relevant first, before any of that). `answer.truncated` is now true only when a governing requirement's statement or reason was shortened or a governing requirement was left out; evidence left out is counted in the new `answer.droppedEvidence` and does not set it. The result's own `truncated` flag is unchanged: it still says that more ranked rows exist. A governing requirement's reason of up to 1,200 characters (was 280) reaches the answer whole. A longer one keeps its opening sentences and its closing one, and `why.cut`, directly after `why.text`, says how many sentences were left out and the call that shows it whole, for example `reason cut: 2 more sentences; kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a reason that lives in the body); the same note replaces the text when the answer is trimmed to its byte budget. Earlier reasons and not-governing entries carry the same marker when cut, so nothing is cut silently. A result whose first next action is required (such as the firm-edit review's ask to record the person's reason) now lists `nextActions` before `data` in the JSON result; the review's text already opens with the ask, and a test now holds that.

  Technical summary: `trimEvidenceStep`, `trimGoverningStep`, `fitSearchAnswer`, `requirementStatementClipped`, `SearchAnswer.droppedEvidence`, `SEARCH_ANSWER_LIMITS.reasonChars`, `reasonCutNote` and `proseOf` in `packages/cli/src/search-answer.ts`; `leadWithAnswer` in `packages/cli/src/public/operations/discovery-executors.ts`; `EarlierReason.cut` and `reasonCutCall` in `packages/agent-core/src/reason-text.ts`; key order in `toKibiResult` (`packages/cli/src/public/operations/result-envelope.ts`). REQ-search-answer-reason-length is restated, and REQ-search-answer-cuts-governing-last and REQ-search-result-leads-with-governing are recorded; all three await the owner's approval.

- df55485: **`kb_search` shows a governing requirement's statement whole up to 1,200 characters, a longer one cut with a marker.** The statement of each governing requirement in the answer was clipped at 300 characters with only an ellipsis, which could hide the clause that mattered. It is now shown whole up to 1,200 characters. A longer one is cut to 1,200 characters and `statementCut`, directly after `statement`, names the call that shows it whole, for example `statement cut: kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a statement the body derives). A cut statement sets `answer.truncated`; when the answer must shrink to its 16 KB budget a statement is still removed after the reasons and the evidence, and its marker with it.

  Technical summary: `SEARCH_ANSWER_LIMITS.statementChars` (300 to 1,200), `requirementStatementCut` (replaces `requirementStatementClipped`), `SearchAnswerRequirement.statementCut` and `trimGoverningStep` in `packages/cli/src/search-answer.ts`. REQ-search-answer-statement-length is recorded and the 300-character clause leaves REQ-search-answer-governing-statement.

- 6dd7f29: **Skills cover conditions, reading search results and replacing firm rules.** The `kibi-usage` and `kibi-decisions` skills and the session brief now cover the steps that went wrong most often in benchmark runs. A condition the person puts on a rule ("for now", "until ...", "since nobody ...") goes in `restsOn` on the same `kb_record`, in their words, and a task that touches the condition of a governing rule's `rests on` raises it before changing code. They say where the rule is in a search result (`data.answer.governing[]`: `id`, `statement`, `why.text`, `restsOn`, `firmness`), to read those fields whole over MCP and CLI JSON, and to search again with the task's own terms, or raise `limit` or pass `offset`, when the result is truncated and no returned rule covers them. Hook rows are the rules of the code in view: a rule governs a request only if its statement covers the behaviour asked for. `kibi-decisions` gives one working recipe with exact payloads for replacing a firm rule (one `kb_upsert` of the new requirement with `origin.ref`, the `supersedes` link and `## Why this changed`, then closing the old one; not `kb_record` first, which writes a firm requirement the next write cannot change) and the error a firm requirement's `kb_upsert` returns without `origin.ref`. At level `remember` the skills ask only for the steps a result's `nextActions` lists and `kb_model` only when listed. They close with `kb_check` with `changed: true`, fix every blocking finding on what the agent wrote (including ones its own write introduced) and re-run until `commitAllowed` is true; `kb_check` with `rules` is a probe, not the closing check. A rule that shows `restsOn` is raised before changing code unless the person's message is the one changing that rule. The session brief, and so the managed section of `AGENTS.md`, gains three short lines for the first three points.
- b0b6f6c: **An unknown skill or skill resource is a typed rejection.** `kb_skills_load` and `kb_skills_read` with a skill id or resource that does not exist now fail with `SKILL_NOT_FOUND` or `SKILL_RESOURCE_NOT_FOUND` (or `VALIDATION_FAILED` for a path outside the skill), keep the message and the list of declared resources, and are recorded by anonymous telemetry as `rejected` instead of `error`. Other skill failures keep the original error as their cause.
- 0b9fbe7: **`kb_check` with `changed: true` and `kibi check --changed` take about 3 s instead of about 30 s when the working tree stages the whole knowledge base.** On an onboarded 180-requirement KB (about 830 `.kb` files not yet committed, three edited sources, a requirement written just before) the commit gate took 30 s before and 3.0 s now; the output is byte-identical apart from the snapshot tree hash, which covers the written requirement.

  The staged file-coverage analysis parsed every relationship shard and every staged requirement document again for each inventory entry, so its cost grew with the number of changed files times the size of the KB. It now indexes the `implements` rows of each shard once and collects the staged requirement documents once per analysis, and returns early for entries without symbols. The findings and their order are unchanged.

  Technical summary: `analyzeStagedFileCoverage` (`traceability/staged-file-coverage.ts`) builds a per-content `Map` of `implements` edges (memoized by content), the list of relationship paths and the staged requirement documents before the inventory loop; `edgesOf`, `changedRelationshipEvidence` and `relevantEntityEvidence` read from them.

- 1623673: **A staged file that loses its last requirement link is now flagged.** Editing a file such as a `.css` or `.json` while the same change removes its only `implements` link used to pass silently, because the link it had before the change still counted as ownership. Now a file that survives the change is judged by the links the change leaves, so `staged_file_ownership_missing` or `staged_file_impact_review_needed` appears. A deleted file still shows the ownership it had before.

  `analyzeStagedFileCoverage` takes ownership and relationship shards from the effective (post-change) state for every file whose status is not `D`, and from head only for deleted files. The owner-findings candidates in `check` come from the same coverage result, so removed links no longer leak into them.

- 5d13e61: **The commit gate and `kb_check` with `changed: true` run their SWI-Prolog checks side by side, so a check after a knowledge write takes about 2.3 s instead of 3.0 s.** On an onboarded 180-requirement KB (three edited sources, a requirement written just before, knowledge committed) the staged check took 3.0 s before and 2.3 s now (median of 3); the findings, messages and exit codes are byte-identical.

  The gate used to start the consistency check, the evidence-floor check and the symbol-rule check one after another, each in its own SWI-Prolog process that costs about a second to start. It now starts them together and reads each result where it used to run, so findings keep their order and an early exit (a blocking finding, a drifted inventory, an error) still stops at the same point. Whatever was started and not used is awaited and removed before the command returns, so no process or scratch store outlives it. A gate that is refused before it needs the symbol rules starts one scratch store it does not use, which costs a little CPU on that path.

  Technical summary: `createEarlyWork` (`traceability/early-work.ts`) starts a piece of work and returns a taker; `settle()` awaits everything started and discards the untaken results, and runs in a `finally` of the staged gate in `checkCommand`. `projectedTempKb` (`traceability/temp-kb.ts`) creates and projects a scratch store and removes it again if the projection fails.

- e4e1520: **`kb_supersede` honours `dropsReason`.** A reason for dropping an assumption or relationship of the replaced requirement is now applied and noted in the plan, as it already was in `kb_upsert`.
- e4e1520: **A symbol re-pointed by `kb_supersede` keeps its source coordinates.** The command syncs the symbols it moved right after the write, so their source file and line are not left empty until the next sync.
- 3859a4d: **Replace a requirement from the MCP server.** `kb_supersede` is now an MCP tool, so an agent on any host can plan and apply a supersede without a shell. The default tool list grows from 19 to 20 tools.

  Technical summary: `kb_supersede` joins `MCP_TOOL_ORDER` and the tool registry and runs the same operation as `kibi supersede`; the `core` profile is unchanged and the tool is offered through the CLI route at level `remember`. The operation description and two field descriptions are shorter, the full-list size ceilings in the tool-surface test rise from 126,000 to 133,000 characters and from 62,000 to 67,000 model-facing characters, and the docs, skills, contract fixtures and tool-count proof now say 20.

- e4e1520: **A firm requirement can no longer be replaced without the person's words.** `kb_supersede` now checks the requirement being replaced, not only the new one: replacing a firm rule, or writing a firm replacement, is refused with `firm_without_human_words` unless `origin.ref` quotes the person.
- 79a94f8: **Telemetry events say whether they come from internal use.** Anonymous telemetry events carry an `internal` flag, so maintainer and benchmark runs can be filtered out of usage figures. Whether events are recorded, the channel and every other field are unchanged.
- 94fdaa6: **`kb_upsert` fills in what it can compute.** A requirement write no longer fails on the semantic inventory version, source field, source hash or logic claims: Kibi derives them from the statement, and a value you send that is stale or malformed is replaced instead of refused. An update that only adds a link no longer needs `properties.title` and `properties.status`; the stored ones are kept. The result lists each value Kibi filled in or replaced in `derivedFields`. A claim's `status` in `semantic_inventory`, `why`, `origin` and `firmness` are still yours, and the coherence checks (missing propositions, a firm decision, unresolved symbols, pair reviews) still refuse as before.

  Technical summary: `validateUpsertForCommit` strips `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash` and `logic_claims` from a requirement payload before judging it, so the existing inventory derivation (`withServerSemanticInventory`) always applies, and `inheritStoredIdentity` reads the stored entity only when title or status is missing. `derived-fields.ts` builds the `{field, action: filled|replaced|ignored}` report returned as `derivedFields` by `kb_upsert` and `kb_validate_upsert`. The input schema no longer requires `properties.title` and `properties.status` (a create without them is still refused by entity validation) and no longer constrains the version constant, hash pattern, source-field enum or claim-key pattern of the derived fields. Contract goldens and MCP fixtures are regenerated.

- e4e1520: **`kb_upsert` and `kb_validate_upsert` accept a link-only write.** `properties` is no longer required, so a write that only adds relationships needs just `type` and `id`.
- 5b46a2e: **`kb_upsert` reads a relationship written as `{type, target}`.** A symbol upserted with `relationships: [{type: "implements", target: "REQ-x"}]`, the shape `.kb/symbols.yaml` uses, is now recorded as `{from: <the symbol>, to: "REQ-x", type: "implements"}` instead of failing validation, and the result lists the rewrite in `aliasesApplied`. When the upserted entity cannot start that type (a symbol with `verified_by`), the call is refused with a `retry` carrying `{from, to, type}`: the target as `from` and the entity as `to` when the type can only end at that entity's type, otherwise a `<placeholder>` naming the source. `dryRun` lists the same input as its next action. `{from, to, type}` is accepted as before.

  Technical summary: `normalizeUpsertInput` (`cli/src/operations/mutation/upsert-input.ts`) runs as the operation's input `normalize` (before schema validation) and again in `executeUpsertRequest`, deciding by the same entity-type table as the manifest extractor (`VALID_RELATIONSHIP_DIRECTIONS`, now exported and checked against `schema/relationships.pl`). A row it cannot start is refused with the `relationship_source_unreachable` issue; the retry comes from `retryForIssues` (the write and `withDryRunRetry`) and from the new `InputRecovery.refineRetry` hook on a schema refusal. kb_upsert's result schema gains `aliasesApplied`.

- e4e1520: **A `Why this changed` section is kept as written, and the staged gate checks the supersede reason.** `kb_upsert` and `kb_supersede` no longer fold that section into `Why`, and `kibi check --staged` now reports a staged requirement that replaces another without a reason, which the consistency gates used to let through.
- de26fb5: **A workspace-less Kibi MCP server no longer runs another directory's code.** A server started with no workspace (`KIBI_MCP_NO_WORKSPACE=1`, such as the Antigravity launcher outside a project) now keeps the routing boundary of an attached server: a `workspaceRoot` the client did not open (no MCP root holds it and it is not listed in `KIBI_MCP_ROUTABLE_ROOTS`) is read by the server's own `kibi-mcp`, never by a `kibi-mcp` installed in that directory.

  Technical summary: `WorkspaceRouter.routeUnattached` checks `isRoutable` and starts the child with `resolveChildCommand(root, { ownEntryOnly: true })` when the target is outside the client's roots and the allowlist.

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
- Updated dependencies [30563b6]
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
  - @getkibi/core@0.37.0

## 3.31.1

### Patch Changes

- 01d37e5: Projects that still depend on the earlier unscoped `kibi-cli`, `kibi-mcp`, `kibi-core` and `kibi-runtime` names now get their update through `npm update`: each name publishes a deprecated forwarding release inside the version range of its last unscoped release, so existing ranges resolve it, and it depends on the matching `@getkibi` package. The forwarding releases also ship type declarations and the packages' JSON data, so TypeScript imports and data imports through the old names keep working. The publish workflow now waits until npm serves each version before the later steps run, and those steps can be retried from Run workflow once everything is on npm.

  The four packages declare `publishConfig.access: public`, which the forwarding releases and the scoped packages need to publish.

- b335ddb: `kb_search` summary answers keep one line of guidance in `answer.note`: answer a why question from the recorded why, say when no reason is recorded instead of supplying one, and treat links as discovery, not proof. Hosts that use Kibi through the CLI never see the tool description, so this line is the only reminder they get with each result. The rest of the static note stays out of summary answers; `fields: "full"` still returns all of it.
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
  - @getkibi/runtime@2.35.1
  - @getkibi/core@0.36.1
  - @getkibi/agent-core@0.17.1

## 3.31.0

### Minor Changes

- 70110e0: `kb_search` summary responses are ~22–35% smaller on the wire while keeping all five ranked decision cards, statements, recorded reasons, and situational warnings intact. Agents spend less context on repeated JSON boilerplate and make no additional follow-up `kb_query` calls. Full uncompacted payloads remain available with `fields: "full"`.

  Technical summary:
  - `packages/cli/src/search-answer.ts`: `answerQuotedIds` now includes governing requirements with clipped statements so `slimAnsweredMatches` drops redundant `line` copies; `factAtDetail` omits `title` (when `claim` is present) and default `status: "active"` in summary mode; `answerNote` omits its static boilerplate tail in summary mode while preserving all situational warnings; `compactSearchAnswer` omits empty lists, default values, and `verdict: "none"` in summary mode.
  - `packages/cli/src/public/operations/discovery-executors.ts` & `packages/cli/src/search-hints.ts`: omit default false booleans and empty lists from `queryAnalysis` in summary mode, and compact `queryAnalysis.hints` on strong fused searches to `{ id, score }` (omitting `provider` and item `title`, while keeping `diagnostics` and `shadow`).
  - `packages/cli/src/public/operations/specs/discovery.ts`: move the static `answer.note` guidance once into `searchSpec.description` and update CLI/MCP contract fixtures.
  - `packages/mcp/src/server/tools.ts`: `withAgentVisibleText` omits the redundant trailing `decisionSearchText` summary for `kb_search` when embedding `JSON.stringify(data)`.
  - `scripts/retrieval-eval/cards.ts`: measure serialized summary payload characters instead of card lines alone.

- All Kibi npm packages now publish under the `@getkibi` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, the host packages, plugins and grammar packs). The commands (`kibi`, `kibi-mcp`), the MCP Registry server id (`io.github.Looted/kibi-mcp`) and the KB format are unchanged. Move a project by replacing the old packages with the new ones; the install guide's "Moving to @getkibi packages" section has the steps.
  - This release publishes the old unscoped names one last time as forwarding packages that install and run the matching `@getkibi` version (`kibi-cli`, `kibi-mcp`, the host packages and the plugins), so `npm update` moves an old install onto the new code. Running `kibi` or `kibi-mcp` through one prints a one-line notice on stderr; `KIBI_SILENCE_MIGRATION_NOTICE=1` hides it. `kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages have no code to forward and get no new version. Every old name is marked deprecated on npm with a link to the guide.
  - The Claude Code, Codex, Cursor, ZCode, Vibe and Antigravity launchers and the MCP workspace router find `@getkibi/mcp` and still accept a project that installs only `kibi-mcp`.
  - `kibi-plugin-*` and `kibi-lang-*` names in `package.json` `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` are read as the matching `@getkibi` package, and a plugin installed only under its old name loads from the `@getkibi` package it forwards to.
  - The OpenCode plugin reads `@getkibi/opencode` and `kibi-opencode` entries in `opencode.json`, updates the package the entry names, and tells a `kibi-opencode` entry to switch.
  - The Codex and Cursor packages declare `@getkibi/cli` and `@getkibi/mcp` as peer dependencies.

### Patch Changes

- 88931a5: kibi-opencode now depends on `@opencode-ai/plugin` 1.19.6 and `@opentui/core` / `@opentui/solid` 0.9.9. The other packages only raise their `semver` development dependency to 7.8.6; their published code is unchanged.
- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- 1abb284: A firm requirement that the code already contradicts can now be recorded as in doubt, so it is no longer cited as support for a change:
  - `kb_review_firm_edit` takes a `contradicted` verdict (with `statementVersion` and a note on what the code does) when the code before the edit already says something other than a current firm requirement. It is stored under `.kb/code-contradictions/`, apart from the firm-edit receipts.
  - While it is open, `kb_search` leads the requirement's card with the doubt, hooks in every harness label the requirement as contradicted, the firm-edit note shows the recorded note beside the statement, and `keeps` is refused for it.
  - `kibi check --staged` reports `firm_requirement_contradicted` and `kb_check` reports the new `firm-requirement-contradicted` rule, both blocking, until the person decides: supersede or restate the requirement with their words, or record a `holds` verdict with their words in `requestQuote`.
  - The firm-edit note, the commit gate's `firm_edit_unreviewed` suggestion and the `kibi-decisions` skill now separate the two cases: `changes` when the edit makes the statement false, `contradicted` when the code already did.

- ae0494f: A `keeps` firm-edit receipt now attests the requirement's whole current statement, not just the edit:
  - Firm-edit notes in every harness quote the full current statement of each firm requirement they name (up to four), with a short statement version, and say that `keeps` means the code after the edit does everything the statement says. When the edit makes any part false, the verdict is `changes`: name the part to the person and propose superseding the requirement.
  - `kb_review_firm_edit` refuses a `keeps` review unless it carries `statementVersion`, the version of the requirement's current statement. The refusal quotes each such statement with its version, so one retry is enough on any host or from the CLI. A `changes` review needs no version.
  - The commit gate's `firm_edit_unreviewed` and `firm_edit_breaks_rule` findings show the statement's version and ask for it in the review input.

- 3754059: npm package pages now say what each package does and who it is for. `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, the Codex, Cursor and OpenCode plugins, `kibi-plugin-sdk` and `kibi-plugin-builtin` have descriptions that name Kibi as the requirements framework for AI coding agents and gain npm `keywords` (requirements, requirements traceability, AI coding agents, MCP and the agent hosts they serve); the VS Code extension gains the same search keywords. The MCP registry entry for `kibi-mcp` now opens with the same definition.
- 5a784c4: Kibi now describes itself everywhere the way the landing page does: a requirements framework for AI coding agents. The documentation's opening page, the README and package READMEs, the npm package descriptions, the MCP server description, and the Codex, Antigravity, Cursor and Mistral Vibe plugin listings no longer call it an "agent-native requirements compiler" or a "queryable knowledge base".
- 41583d4: Fewer wasted round trips when an agent works on code a firm requirement governs:
  - Firm-edit notes in every harness now end with the exact `kb_review_firm_edit` input for the touched symbols (requirement, file, symbol), leaving the verdict and the note for the agent.
  - `kb_review_firm_edit` now returns the commit gate's verdict on the reviewed files with the new receipts (`check`, or `checkError` when the gate cannot run), and every harness's hooks count that call as the impact check of those files, so no separate `kb_check` is asked for.
  - `kb_upsert` and `kb_validate_upsert` now report every schema error of an entity or relationship in one rejection instead of one per call, leaving out errors that only repeat another.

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
  - @getkibi/core@0.36.0
  - @getkibi/runtime@2.35.0

## 3.30.0

### Minor Changes

- 1a01cfe: Impact reviews no longer need a hand-built record. On a large staged change, `kb_prepare_impact_review` returned the complete evidence and an unauthored record template for every file, which outgrew a host's tool-result cap.
  - `kb_prepare_impact_review` (CLI `kibi prepare-impact-review`) returns the record headers, bindings and residual obligations, a row per file (status, disposition, analysis status, requirement ids, pending obligations) and each scoped requirement once with its before and after fingerprints. It pages within the result budget (`offset`), and every page carries the scope fingerprint and file count. Complete evidence is returned only for the files named in `paths`, on the page that lists each file's row. Neither paging nor `paths` narrows the review inventory.
  - The record schema is published once, as the `kibi-commit-review` skill resource `resources/impact-review.schema.json`.
  - New operation `kb_author_impact_review` (CLI `kibi author-impact-review`) writes `.kibi/impact-review.json` for the staged scope from the reviewer's decisions; Kibi captures the evidence itself. It refuses decisions made against a different scope fingerprint, refuses a record that fails strict validation and leaves the existing file unchanged, keeps an earlier decision only for a file whose evidence and requirements are unchanged and reports the ones it drops. It never stages the record, generates a decision or creates proof.
  - When the person signs the review, the agent saves its decisions with an empty `reviewer.id` to `.kibi/impact-review-decisions.json`, and the person adds their id and runs `kibi author-impact-review --input .kibi/impact-review-decisions.json`.
  - A hand-written record still validates.

- 8cb077c: Kibi now works in a directory that is not inside a Git repository. Before, `kibi init` there failed with a long diagnostic that led with `KIBI_BRANCH`, and following it left every later command failing again. Now `kibi init` sets up the workspace, and search, query, record, upsert, check and sync work on one knowledge store for the directory, reading every `.kb` file on disk as input.

  Kibi says what is missing instead of failing: `kibi init`, `kibi doctor`, the agent hosts' session start, `kibi status`, `kibi check` and the first MCP result of a session carry a `no_git_repository` advisory that names what is off (the commit gate, Git hooks, impact review and per-branch knowledge) and recommends `git init`, then `kibi init`. The agent instructions and the session brief say to finish each change with `kibi check`. The features that need Git (`kibi check --staged`, `kibi check-generated --staged`, `kibi check-diff`, `kibi hooks install`, `kibi branch ensure` / `migrate`, `kibi gc`, impact review, `kibi signoff`) refuse with the new code `GIT_REQUIRED` and name the Git-free alternative.

  After `git init`, the first Kibi call carries the knowledge over to the new branch (pending-source receipts bind the untracked `.kb` files) and keeps the old store under `.kb/recovery/no-git-adoption/`. A `.git` entry that Git cannot read is still a failure, now coded `GIT_REPOSITORY_UNREADABLE`, so knowledge is never split from the branch it belongs to. The error reference has a "Working without Git" entry, and usage telemetry records whether a workspace has version control (`vcs`, `vcs_reason`), never a path.

  Technical summary: `kibi-agent-core` adds `version-control` (`findRepositoryMarker`, `noGitAdvisory`, `noGitAdoptionNotice`, `NO_GIT_UNAVAILABLE_FEATURES`) and `checkoutSessionNote` / `workspaceTelemetryVcs` in `checkout-hooks`, which every host's session start now uses. The branch resolver attaches the reserved store `kibi-internal/no-git` (refused as a `KIBI_BRANCH` value) when the workspace probe finds no repository. `kibi-cli` adds `vcs/` (workspace probe, source inventory, Git boundary, adoption, advisory) and the `GitRequired` operation error, re-exported through `kibi-runtime`. `NOT_A_GIT_REPO` is replaced by `GIT_REPOSITORY_UNREADABLE`.

- c1fe951: Kibi levels: a project chooses how hard Kibi holds the agent to its requirements.
  - `test` (the default, and what every project ran before): Kibi records requirements, links them to code and catches contradictions, and also asks for the scenarios, linked tests and proofs that show each requirement holds.
  - `remember`: Kibi records requirements, links them to code and catches contradictions, and asks for no scenarios, tests or proofs.

  The level is `kibi.level` in the root `package.json`, or `level` in `.kb/setup.json` when there is no root `package.json`. Only `kibi init` writes it: at a terminal it asks the person (test recommended); without one it records `--level remember|test`, or `test`. No MCP tool or CLI JSON route writes it, and an unknown value is reported by `kibi check` and read as `test`. The `kibi-bootstrap` skill now has the agent ask the person for the level before it runs `kibi init --level`.

  At `remember`:
  - A plain `kibi check` and the commit gate run the knowledge rules and skip the verification rules (`evidence-floor`, `symbol-coverage`, `must-priority-coverage`, `must-positive-scenario`, `proof-contract-claims`, `proof-contract-symbols`). An explicit `--rules` selection still runs what it names.
  - A current requirement with `required_evidence: tested` or `proved` is reported by the new non-blocking rule `required-evidence-above-level`, and `kb_upsert`/`kb_record` refuse a write that raises `required_evidence` to `tested` or `proved` (`LEVEL_DOES_NOT_CHECK_EVIDENCE`) until a person chooses `test`.
  - A requirement write's `nextActions` still list the `kb_model` and pair-review steps, and no scenario, test or proof step.
  - The MCP server does not list `kb_ingest_proof`, and `kb_skills` does not offer `kibi-provable-code` (it still loads by id).

  At `test`, `kibi check --staged` now reports, and does not refuse, an `evidence-floor` finding on a requirement the commit adds; a requirement the commit changes still blocks.

  KB schema 20: `kibi migrate` raises the schema and writes no level, so an existing project stays at `test`. The upgrade notes say how to choose `remember`.

- 742b922: At Kibi level `remember`, the MCP server's `full` tool profile now lists only the knowledge tools: `kb_query`, `kb_search`, `kb_status`, `kb_skills`, `kb_graph`, `kb_model`, `kb_upsert`, `kb_record`, `kb_delete`, `kb_check`, `kb_review_firm_edit` and `kb_apply_plan`. It adds `kb_plan_bootstrap` and `kb_compile_intent` while the knowledge base is empty, and `kb_prepare_impact_review` and `kb_author_impact_review` while the project has an impact policy (`.kibi/impact-policy.json`). The server instructions name `kb_find_gaps`, `kb_coverage` and the hidden planning tools as project CLI commands, which still run them. At level `test` nothing changes.

  Before this change a remember session listed 18 tools. Now it lists 12, which is about 58,000 characters of tool definitions fewer for hosts that load every schema up front. The server decides the list, so it is the same in every host and for any MCP client.

- 17bb194: Every operation result now keeps its data within 24,000 characters, on MCP and on the CLI JSON route alike. On a large KB, `kb_coverage` returned 5 MB by default and 21 MB with `limit: 500`, which hosts with a tool-result cap refuse.
  - One shared fitter cuts list results (`kb_query`, `kb_search`, `kb_find_gaps`, `kb_graph`, `kb_sparql_remote`) to the rows that fit, always at least one. A cut result carries `truncated`, `truncation` (`returned`, `total`, `omitted`, `nextOffset`), a `RESULT_TRUNCATED` info diagnostic and a next action that repeats the call with the next `offset`. A single row past the budget is cut and names the parts it left out in `omittedFields`.
  - `kb_coverage`, and `kb_query` without an `id`, return summary rows unless the call passes `fields: "full"`. `kb_coverage` returns `repairPlanSummary`, `symbolRepairPlanSummary` and `migrationPlanSummary` unless `fields: "full"`, reports `matched` (the rows its filters select), and fits its own result to the budget.
  - A repeated `kb_coverage` call on an unchanged store reuses the computed report instead of recomputing it for every page.
  - A `kb_check` with `rules` lists its findings in pages (new `offset` input) instead of in full. The `symbolDebt` file list fits into what the budget leaves and counts the rest in `filesOmitted`.
  - `kb_graph` takes `offset` and reports `nodeCount`; `maxNodes` and `maxEdges` are capped at 2,000 and 5,000.
  - A list or report read whose data is still over 64,000 characters is refused with `RESULT_TOO_LARGE`. Outputs with no smaller form, such as `kb_status`, are returned whole.
  - `kb_job_status` returns a finished job's data once instead of with its text.
  - The `kibi coverage`, `report`, `signoff`, `migrate` and `query` commands still print the whole report.

### Patch Changes

- 71f0537: Agents now get Kibi's change steps where they actually look, and stop asking you about things that are not decisions. The session brief every Kibi surface opens with says when to take each step: record a rule you state in the same turn, without asking, and run the linked tests and `kb_check` with `changed: true` before the final message. `kibi init` now builds the `AGENTS.md` section from those same lines, so agents without a Kibi plugin read the same steps. A rule you state is approved by your own words: `kb_record` no longer asks you to confirm its statement, and the stop reminder skips the signoff view when that is all a session recorded. Run `kibi init` again to refresh the `AGENTS.md` section; `kibi doctor` reports it as outdated until then.

  Technical summary:
  - `kibi-agent-core`: `SESSION_BRIEF_LINES` reworded (record in the same turn, no permission needed; tests and `kb_check` with `changed: true` before the final message); the no-Git variant replaces that step. The firm-edit notices and the signoff stop reminder say a keeps receipt needs no approval from the person and that a rule recorded in their own words needs no signoff view.
  - `kibi-cli`: `agentInstructionsFor` builds the managed `AGENTS.md` section from `sessionBriefFor`, adds whom to ask, firm-code edits, committing and the skill line; `captureFollowUp` no longer lists a statement `signoff` in `approvalsNeeded` (`CaptureApproval.kind` drops `signoff`); `kb_review_firm_edit`'s description says a receipt needs no approval.
  - Skills: `kibi-usage` 3.2.0 (load-trigger description, the ask-only-for-decisions rule, call shapes, `nextActions` sent as returned, tests and changed check before the final message, levels, commit only when committing, new `resources/proof-first.md`); `kibi-decisions` 1.16.0 ("What needs the person, and what does not", level-aware recording, shorter validation list, inline `kb_review_firm_edit` shape); `recording.md` "After kb_record"; `workflows.md` recipes record through `kb_record` and the closeout contract becomes "Finishing a change"; `hook-snippets.md` documents the changed check line and `symbol_semantic_review_needed`.
  - KB: `REQ-kb-upsert-approvals-needed` no longer lists the statement signoff; new `REQ-init-agent-instructions-carry-brief` and `REQ-kibi-skills-ask-only-for-decisions` with scenarios and tests.

- 6cdc2ee: `kb_search` now accepts `question` as another name for `query`, over MCP and on the CLI JSON route. Agents that call `kb_search` before its schema is in their prompt often send `question`; that call used to fail with `VALIDATION_FAILED`, and some hosts then printed the whole input schema back (about 5,000 characters). Input that sends both `query` and `question` is still refused, and the advertised schema still lists only `query`.

  Technical summary: an input field can declare other accepted names with the `x-kibi-input-aliases` schema marker (`packages/cli/src/public/operations/input-aliases.ts`). `prepareOperationInput` and the MCP tool wrapper rename a declared alias to its field before validation when the field itself is absent; `advertisedInputSchema` drops the marker.

- b0168ac: The `kibi://docs` constraints resource no longer says the server sends no telemetry and makes no network requests. It now says what does leave the machine: anonymous usage telemetry (operation names, outcomes and durations, never code, paths, queries or KB content), which `kibi telemetry disable`, `KIBI_TELEMETRY=0` or `DO_NOT_TRACK=1` turns off and which is off in CI and under test runners; git fetches of pinned KB dependencies; and the opt-in `kb_sparql_remote` tool. The `kibi_overview` prompt and the overview resource now list the whole tool set, including `kb_record`, `kb_skills`, `kb_review_firm_edit`, `kb_model` and the planning tools.

  The kibi-opencode README describes the decision hooks the plugin runs on OpenCode v1: stated-rule capture with a `kb_record` template, a one-time stop before an edit of code that implements a firm requirement, and a capture or signoff request when a session goes idle.

- 15c0170: `kb_search` and `kb_check` give each entity, statement and piece of advice once.

  `kb_search`: a result whose entity the answer already quotes (a governing requirement with its whole statement, a fact with its claim) now carries only its `entity` `id`, `type` and `title`, its `score` and its `reasons`, without the snippet and evidence that repeated the answer. Every other result keeps its summary fields, and `fields: "full"` returns every result whole. On the repository's own questions a search result is 8 to 15 percent smaller.

  `kb_check` with impact diagnostics:
  - A `requirement_statement_unverified` diagnostic quotes the requirement's statement once, in `evidence.statement`; its message points there instead of quoting it again.
  - Advice that diagnostics of one kind share is listed once in the new `impactAdvice` array. Each such diagnostic carries `advice`, its index there, in place of `suggestion`; a diagnostic with advice of its own keeps its `suggestion`. The text output and `kibi check --staged` are unchanged.
  - `extractedSymbols` entries no longer list `linkedEntityIds`; `linkedEntities` lists every link with the symbol it comes from.

  A check scoped to a large file is 18 to 23 percent smaller, and a scoped check that was refused as over the 64,000-character ceiling (for example on `packages/cli/src/search-answer.ts`) now returns.

- e477332: Kibi's harness plugins now display the Kibi icon consistently across Claude Code, Cursor, Codex, and light- or dark-theme MCP clients. The Claude Code npm package now includes its bundled slash commands (`commands/kibi-signoff.md`), the Codex plugin adds `interface` metadata and starter prompts in `.codex-plugin/plugin.json`, and the VS Code extension now registers the Kibi MCP server through VS Code's `mcpServerDefinitionProviders` API instead of an unsupported static `contributes.mcp` block.

  Technical summary:
  - `kibi-claude`: bundled `assets/logo.png`, added `icon` and `displayName` to `.claude-plugin/plugin.json` (removing the unsupported `icon` field from the `kibi-claude` entry in `.claude-plugin/marketplace.json`), and added `assets` and `commands` to `package.json` `files`.
  - `kibi-codex`: kept `.codex-plugin/plugin.json` (so Codex continues loading `.mcp.json` and `hooks/hooks.json`), bundled `assets/logo.png` and `assets/composer-icon.svg`, and added `interface` presentation metadata (`displayName`, `shortDescription`, `defaultPrompt`, `brandColor`).
  - `kibi-cursor`: bundled `assets/logo.svg`, declared `logo` in `.cursor-plugin/plugin.json`, included `assets` and `LICENSE` in package outputs, and synced `plugins/kibi-cursor`.
  - `kibi-mcp`: removed `theme: "dark"` from `KIBI_ICONS` so MCP clients render the icon on both light and dark backgrounds.
  - `kibi-vscode`: replaced the non-functional static `contributes.mcp.servers` block with `contributes.mcpServerDefinitionProviders` and `vscode.lm.registerMcpServerDefinitionProvider` (workspace-gated on `.kb/manifest.json`, passing `KIBI_MCP_ATTACH_ROOT`, resolving `kibi.mcp.serverPath` → project-local `node_modules/.bin/kibi-mcp` → PATH, and degrading gracefully on older VS Code hosts).
  - `kibi-zcode`, `kibi-vibe`, `kibi-opencode`: added `LICENSE` to package payloads, standardized marketplace `homepage` URLs to `https://looted.github.io/kibi/`, removed the stray nested `packages/opencode/.changeset/` file, and added an icon drift test (`scripts/tests/plugin-icons-drift.test.ts`).

- bf18c03: `kibi prove` and `kb_ingest_proof` now work with large test suites, and `kibi prove --test` on a Playwright integration runs only the selected tests' specs.
  - A `kibi.proof-run.v1` artifact may carry up to 100,000 proof results (was 1,000). A Playwright reporter writes one result per case and project, so a suite with more than 1,000 cases could never get a receipt, not even for one test. An artifact over the cap is still rejected, and the error now states how many results it held. The protocol version is unchanged: the advertised `kb_ingest_proof` schema only raises `proof_results.maxItems`.
  - Proof ingest accepts a Playwright run that `kibi prove` narrowed to the selected tests' `proof_bindings[].source_file` specs. Ingest used to refuse every narrowed run because its `command_argv` differed from the configured command, so narrowing never produced a receipt. A narrowed run is accepted for a test only when it ran every spec file that test is bound to, and only when each appended argument is a spec file of a test ingested from that run. The receipt records the command that ran; the execution fingerprint still binds the configured command.
  - When proof ingest refuses an integration's artifact, `kibi prove` lists the refusal in `failures`, still prints the JSON summary with the other integrations' receipts, and does not record the refused integration as ingested, so `--resume` runs it again. Before, the refusal ended the command with no summary. Engine, lock and rollback errors still end the command.
  - The JSON summary lists each integration that `--test`, `--requirement` or `--stale` could not narrow in a new `notNarrowed` field (`[{"integration", "reason"}]`), so a caller that reads only stdout learns why the whole suite ran.
  - Ingest hashes the artifact once per ingest instead of once per test, and looks up each obligation's result by key, so a large run is evaluated in linear time.

  No migration is needed.

- df6dbfd: Fixes across setup guard rails, `kb_search`, host integrations, coverage/modeling parity, and release gates ahead of 2026.11.6. Staged commit checks now read the Kibi level from the staged snapshot, shell hooks and non-interactive `kibi init --level` protect recorded Kibi levels and `required_evidence` floors consistently across all hosts, `kb_search` respects branch-store freshness, marks close governing matches as candidates, filters low-similarity meaning noise, and renders readable CLI tables, and `kibi-antigravity` / `kibi-vibe` hooks and MCP launchers work reliably in both workspace and user-global installs.

  Technical summary:
  - Setup & levels: `kibi check --staged` reads `kibi.level` from the captured staged/base Git trees and notes level changes; `kibi init --level` refuses to overwrite a different recorded level non-interactively without `--change-level` and warns instead of crashing on malformed `package.json`; `kibi check` prints unknown-level diagnostics in text and JSON, filters verification quality reviews (`coverage_depth_review`, `logical_coverage_review`) at level `remember`; `kibi doctor` reports the Kibi level and marks Git hooks not applicable outside Git; `kibi migrate` previews managed hook refreshes on schema upgrades and refreshes outdated Kibi-managed blocks in `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`; `kibi signoff` compares against merge-base on clean branches; `kibi-runtime` filters `kibi-provable-code` from `kb_skills list` at `remember`; `kibi-mcp` server instructions omit test-run prompts at `remember`; `evidence-floor` guidance asks the person instead of lowering floors; `result-budget` keeps a truncated prefix and `source` hint for oversized single fields; `kibi init` records fixed telemetry error categories on every refusal.
  - Guard rails & hosts: `kibi-agent-core` parses requirement frontmatter with `yaml` (fail-safe on malformed YAML), resolves requirements by frontmatter `id`, handles Codex `apply_patch` multi-hunk edits, guards `kb_delete`/`kb_apply_plan` and shell `kibi init --level` / file writes, bounds regex execution in read-context matching, fixes shell redirection (`2>file`), destructive command detection, and `sed`/`head`/`tail`/`grep` read parsing, and recognizes `mcp_<server>.<tool>` tool names. `kibi-antigravity` returns `allow` (never spurious `ask` or `auto_approve`) as `PreToolUse` pass-through, hardens Windows `run-node.cmd` and `hooks.json` quoting, scopes `kb-tools.ts` `workspaceRoot` injection to Kibi MCP servers, uses `0700` uid-checked temp state dirs, and adds hook-bundle drift checks in CI/publish workflows. `kibi-vibe` supports deferred MCP `roots/list` + `workspaceRoot` attach for user-scope installs, guards `bash` edits and `mcp_kibi.kb_*` / `kb_record` calls, and secures temp launcher logs/state. `kibi-cursor` delivers held rule-capture notes on any next pre-tool call. `kibi-usage` skill (`3.2.1`) documents read/search hook rows across all host mirrors.
  - Search: `kb_search` cross-checks decision corpus cards and seeds against the attached branch store (never naming un-ingested or corpus-superseded requirements as `Governing`, emitting stale metadata when corpus and store diverge), flags close top governing requirements as `ambiguous` with candidate wording (`REQ-kb-search-close-matches-candidates`), applies a `MIN_MEANING_SCORE` floor (`0.22`), restores `kb_query` title-listing `nextActions` on weak/abstained searches, fixes empty-KB notes, renders card lines and digest headers in CLI tables, places `[retired]`/`[superseded]`/`[closed]` beside card IDs while preserving prohibition clauses on truncation, excludes rationale/context sections from governing coverage, seeds folded decisions by parent card coverage, and rejects whitespace-only queries with `VALIDATION_FAILED`.
  - Modeling, coverage, bootstrap & gates: `kb_coverage` preserves caller `limit` when all rows fit within the result budget so CLI and MCP return identical `repairPlanId` and `legacyMigrationPlan.planId`; `kb_model` preserves existing requirement `title`, `status`, `text_ref` and `tags` when targeting an existing `requirementId` (fixing `kb_record(saidBy: "user")` -> `kb_model` -> `kb_upsert` on firm requirements); bootstrap skips `<!-- BEGIN/END kibi-managed -->` blocks in `AGENTS.md`; `ci-proof-reuse.ts` and `proof.yml` resolve `kibi-requirement-proof` from `derived_from` on member-reused trains and fall back to full proof if the report artifact is missing; merge-train treats newline-containing check lists (including single-entry YAML block scalars) as one check per line; `owner-findings` marks unrecorded extracted declarations as `new`; Playwright narrowing regex-escapes bound spec paths; `plugin-search-hints` and `plugin-treesitter` asset verifiers accept `-dev.` stamped prerelease versions; release docs list all post-`version-packages` refresh steps.

- 4cddea5: `kb_search` and `kibi search` now answer a question with decisions: five one-line cards for the requirements and ADRs that match it best, and up to seven more decisions related by meaning.
  - Each card is one line of at most 300 characters. The words of the question are ranked over each decision's title, statement, facts and implementing symbols, and decisions scoped to the files you pass rank first. Near-identical decisions share one card, which lists the ones folded into it (`fields: "full"`).
  - When the search-hints plugin is installed, its meaning ranking is fused into every search instead of being asked only for weak answers, and the decisions it finds that are not already a card are listed beside the cards. A decision is credited with the meaning of the scenarios, tests and facts it links. Without the plugin, or when it fails, the words rank alone.
  - A requirement is named as governing only when its card covers at least half of the question. When no card does, the answer is weak: it names no governing requirement, lists the question's words that no decision holds, and never says that nothing governs.
  - Passing `type` (`fact`, `scenario`, `test`, `symbol`) searches those entities as before, ten rows by default.
  - `kibi.search-hints.v1` providers are now asked to score every decision and the entities it links, up to 50,000 entities per call (`SEARCH_HINTS_MAX_LIMIT`), instead of returning at most 20 hints.

- 5892438: Reads on a compiled branch store now auto-compile tracked `.kb/` drift when auto-sync is enabled and always report confirmed staleness (`meta.syncState: "stale"`, `branch_store_stale` diagnostic, `answer.scope.syncState`, and a stale-store warning note preserved even when large `kb_query` results are budget-truncated) instead of silently answering as if nothing governs. Dead engine daemon sockets (`ECONNREFUSED`) are reclaimed immediately under the start lock and publication lease while failing closed on non-socket files and ambiguous socket errors and waiting safely for draining daemons. `kb_search` lifts 2-hop tests, 2-hop scenario-assumed clause facts, and up to 3-hop supersession chains in search hints, includes non-superseded `closed` requirements in hint candidates, reranks current ADRs upward on unfiltered broad rationale queries without altering scores or thresholds, and points weak rationale answers to `kb_query({"type":"adr"})`.

  Technical summary:
  - `#829.2`: `ensureBranchStoreCompiled` in `packages/cli/src/utils/auto-compile.ts` detects tracked `.kb/` markdown, relationship shard, symbols manifest, and compiler-fingerprint drift via a persisted `(mtimeMs, ctimeMs, size, ino)` memo (`freshness-memo.json` with Git's racy-tick guard) in the gitignored branch store and runs `executeSync({ compileOnly: true, lockTimeoutMs: 500 })` with single-flight, pending-receipt filtering, extraction-failure hash guards, and 60 s failure backoff; `packages/vibe/bin/hooks/kibi-common.mjs` defaults `KIBI_AUTO_SYNC=0` in hooks; `status.pl` checks `.kb/relationships` shards (`relationship_source_newer`) and exposes query-scoped `kb_query_freshness_json/2`; `discovery-executors.ts`, `result-envelope.ts`, `result-budget.ts`, and `contracts.ts` propagate confirmed staleness across `kb_query` and `kb_search`.
  - `#829.3`: `EngineClient` and `runEngineDaemon` in `packages/cli/src/engine.ts` probe sockets via `probeEngineSocket` (verifying `lstatSync(socketPath).isSocket()` on POSIX paths and unlinking at 0 ms on `ECONNREFUSED` under `startLockPath`), touch `.sock.pid` every 250 ms via recursive `setTimeout` during `shutdown()` drain, anchor start-lock staleness to `statSync(lockPath).mtimeMs` with a 1 s boot keepalive, and wait up to 5 s for draining daemons on `sync --rebuild` and `branch migrate`.
  - `#829.7`: Extracted shared multi-hop requirement lifting into `packages/cli/src/requirement-lifting.ts` for `search-answer.ts` and `search-hints.ts` (2-hop `TEST -> SCEN -> REQ`, 2-hop `FACT <- assumes <- SCEN <- specified_by <- REQ`, up to 3-hop `supersedes` resolution, no `relates_to` or `adr` lifting), made non-superseded `closed` requirements eligible in `searchHintsEntities`, added a pure broad-rationale ADR sort-key rerank (`isBroadRationaleQuery`) in `intent-search.ts`, and added a weak-answer `kb_query({"type":"adr"})` note on unfiltered rationale searches.

- Updated dependencies [71f0537]
- Updated dependencies [6b4bb5d]
- Updated dependencies [708d968]
- Updated dependencies [15b57e2]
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
  - kibi-core@0.35.0

## 3.29.0

### Minor Changes

- 42d3197: Recording a rule the person stated now takes one `kb_upsert` call with the reason in a `why` field, and that call leaves no `kb_check` finding it could have avoided. What only later work can settle (the subject a claim is about, a scenario and a test, a proof) comes back as `nextActions` entries with ready inputs instead of warnings. The write also names the current requirements on the same terms, so an older version of a rule is superseded instead of left beside the new one.
  - `kb_upsert` (MCP and `kibi upsert`) accepts `why` on a requirement. It is written to `rationale` and to the body's reason section (its `## Context`, or an existing `## Why` or `## Rationale` section), and `origin.ref` becomes the `## Source` section of a body that has none. An update without `document.body` revises the stored file. A `why` that is not text, disagrees with a `rationale` sent beside it, or is sent on another entity type is refused with `VALIDATION_FAILED` (rule `requirement_why_invalid`).
  - A requirement write that sends `document.body` without `semantic_text`, for a requirement with no stored `semantic_text`, records the body's statement as `semantic_text`, so the server-filled proposition inventory matches the statement the file holds. Before, such a write derived the inventory from the title and `kibi check --staged` refused the new requirement.
  - A committed requirement write returns `nextActions` (`operation`, `code`, `input`, `reason`, `required`) for `entity-context-missing`, `claim-subject-missing` (the stored inventory with the closest existing subject filled in, alternatives named), and, for a requirement without a test, `evidence-floor` and `symbol-coverage` (a scenario and its `specified_by` link when the requirement has none, a test of its scenarios, `covered_by` per uncovered implementing symbol, and a `kibi prove` step when the floor is `tested` or `proved`). The warnings those steps replace are no longer listed in `warnings`.
  - The write result's `relatedRequirements` lists up to five other current requirements whose title and statement share most of its topic words (numbers do not count, so a floor of 9 matches a new floor of 10), as `{id, statement}`.
  - The rule capture template the Claude Code, Codex, Cursor and ZCode hooks give after a rule prompt carries `why` and ends by pointing at the result's `nextActions`. When the sentence that states the rule, or the next one, gives a reason with "because" or "so that", the prompt-time rule note and the template ask the agent to put that reason in `why`.
  - The generated `kibi-usage` field reference lists `why`.

- 69b636f: `kibi check --staged` now judges a commit only on the declarations it adds or changes. Onboarding records the code that decides each behavior, not every declaration, so most files keep declarations without a `.kb/symbols.yaml` record. The gate used to demand a record for every declaration in each staged file, so a correct one-function change was refused over neighbours the commit never touched.
  - A declaration is in the change when its title is new or its text differs from the base commit after comments and whitespace are stripped. A line inside a method changes the method, not its class. A renamed file is compared with its old path; a copied or added file has no base, so every declaration in it is judged.
  - `symbols_manifest_stale` and `kibi_impact_evidence_missing` block on a missing record only for a declaration the commit adds or changes or whose record it removes, and on an orphaned record only when the commit removes or renames its declaration or adds or changes that record. Every gap the commit creates still blocks.
  - Untouched unrecorded declarations print one non-blocking `Symbol records:` line per file that says no action is required, and appear in the JSON output as `inheritedSymbolGaps`.
  - An unscoped `kibi check` (and `kb_check`) reports the unrecorded declarations of files that have at least one symbol record, per file and as a total, in the text summary and as `symbolDebt` in JSON. It never blocks; rule- or file-scoped checks do not compute it.
  - `symbol-traceability` and `symbol-coverage` no longer flag a symbol whose `symbol_role` is structural, type-shape, config or module and that has no `implements` link, so a schema constant or a type no longer needs an invented requirement link. The staged link rule accepts such a record for a changed declaration unless its kind is function, class, method, property or accessor, or it is a variable whose value is a function.
  - The TypeScript extractor marks a variable whose value is an arrow or function expression (also through parentheses, `as`, `satisfies` or `!`, or as an inline argument of a plain function call) with `callable: true`; `kibi-plugin-sdk` accepts the new optional `callable` field on source analysis v2 symbols.
  - The `kibi-bootstrap` skill states the staged symbol rule at close-out and reports the repository's unrecorded-declaration total as not blocking, without a bulk backfill unless asked. `kibi-commit-review` describes the change-scoped judgement.

  No configuration and no migration: the check narrows, it does not change what a recorded declaration needs.

- 7db492d: `kibi check --changed` and `kb_check` with `changed: true` give the pre-commit hook's verdict on every current change before anything is staged, and every finding now says what it stops. The check the hooks used to recommend after an edit looked only at the edit's impact: on a test project it returned no violations for a new function no requirement owned, and `kibi check --staged` then refused the commit of the same diff. The new mode refused it in 35 seconds with the real index untouched.
  - `kibi check --changed [paths...]` runs the `--staged` gate over a scratch copy of the index with the working tree added (only the named paths and `.kb` when paths are given). The real index is never written and the scratch file is removed.
  - `kb_check` `changed: true` (with optional `sourceFiles`) runs it in a child process and returns `commitAllowed` and the gate's findings.
  - Every finding carries `blocks`: `"commit"`, `"merge"` or `"none"`. The full check tags its violations `merge`; the staged and changed gates tag theirs `commit`; advice is `none`.
  - The post-edit and Stop messages of the Claude Code, Codex, Cursor, OpenCode and ZCode plugins recommend `kb_check` with `changed: true`, and a changed check counts as the impact check they ask for.
  - The staged gate no longer saves its temporary store after every write batch and evaluates the evidence floor only for the requirements the commit touches. A one-function change on a test project with 8,457 entities went from 7m17s to 48s with the same verdict.

- d810927: A passing `kibi check` is now one line, and an unfiltered `kb_check` stays small. On Kibi's own knowledge base a pass went from 89,524 characters of text to 124, and the unfiltered `kb_check` result from 105,413 characters to about 4,300. The list of unrecorded declarations is one flag away.
  - `kibi check` prints `✓ No violations. 66 rules. 2,924 unrecorded declarations in 522 files do not block (kibi check --symbol-debt lists them).` on a pass. `kibi check --symbol-debt` lists the declarations per file after the verdict, as the plain check did before.
  - `symbolDebt` on an unscoped `kb_check` and `kibi check --format json` carries `total` and the new `fileCount`; `files` is listed only with `includeSymbolDebt: true` (CLI: `--symbol-debt`). Migration: read `symbolDebt.files` only after asking for it.
  - `evaluated` gives `ruleCount`; `evaluated.rules` names the rules only when some default rule did not run (a `rules` selection, an uncompiled branch store). Migration: read `evaluated.ruleCount` for the number of rules.
  - A `kb_check` without `rules` keeps to the same 24,000-character budget as a scoped one: advisory findings become counts by id, an unrequested migration plan becomes `migrationPlanSummary` (`includeMigrationPlan: true` keeps it whole), and blocking findings past the budget are grouped by rule, with `count` and every blocking rule kept. A `rules` selection and `kibi check --format json` still list every finding.
  - The `kibi-commit-review` and `kibi-traceability` skills say what a cut result looks like and where the full list is.

- 988bca9: Every MCP session now loads about 15k fewer characters of tool definitions. `kb_upsert` used to advertise the full schemas of `proof_contract`, `proof_bindings` and `proof_receipts`, about 17k characters that nearly every session paid for and almost none used. These three fields are now advertised as one-line stubs. Kibi still validates input against the full contract, so nothing that was refused before is accepted now, and a rejection under one of these fields includes that field's full schema in the error message.

  Operation specs can mark a schema node with `x-kibi-advertised-summary`. `advertisedInputSchema` (exported from `kibi-cli/operations` and `kibi-runtime`) replaces each marked node with a stub that has only its type and summary, and the MCP tool list uses it. `prepareOperationInput` adds one `<path> full schema: {...}` line for each marked field a rejected input breaks, on the CLI JSON route and on MCP alike. A new test caps the size of each advertised tool definition.

- 6ef8bd9: When `kibi check --staged` refuses a new or changed declaration that no requirement owns, it now prints one block for it instead of four findings for the same cause. The block lists the requirements the rest of the file already implements, each with a paste-ready `kb_upsert` input that links the declaration and its tests, and never picks one. On a test project, one new unowned function went from 3,278 characters in four findings to one 788-character block, and pasting the block's input made the next commit pass.
  - One `[BLOCKS COMMIT]` block per declaration stands for its `symbols_manifest_stale`, `kibi_impact_evidence_missing`, `symbol_semantic_review_needed` and `Traceability failed` findings. It names the candidates in id order, a payload for the first three, the CLI form (`npx --no-install kibi upsert --input -`), the new-behavior path and `git add .kb && git commit`. A type gets a `type-shape` record payload instead.
  - `--format json` keeps every underlying finding and adds `ownerFindings` (`blocks: "commit"`, `symbol`, `file`, `line`, `state`, `typeShape`, `causes`, `candidates`, `payloads`).
  - `kb_upsert` `implementedBy` entries accept `coveredBy` test ids; each becomes a `covered_by` link from the same symbol.
  - `symbol_semantic_review_needed` carries `evidence.symbol`.
  - The `kibi-commit-review` skill describes the block.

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

- ccda902: The firm-edit receipt is now an MCP tool, `kb_review_firm_edit`, so the MCP catalog has 18 tools. It records the agent's keeps-or-changes verdict on an edit of code that implements a current firm requirement, exactly as `kibi review-firm-edit` does. Before, it was reachable only through the CLI, and an agent that could not run the project CLI had no way to clear the `firm_edit_unreviewed` finding.
  - The `firm_edit_unreviewed` finding names `kb_review_firm_edit` with the exact input to send, and gives `kibi review-firm-edit --input -` as the route without MCP.
  - The Codex, Cursor and ZCode pre-edit notices and the `kibi-decisions` skill name the tool, with the CLI route beside it.
  - The generated `kibi-usage` operation access reference lists it as an MCP tool.

- 5e46e2b: A `kb_check` scoped to the files an agent just edited now answers about that edit, instead of returning the whole KB. On a test project with a messy KB, the scoped check the hooks recommend returned 655,000 characters, almost all of it violations elsewhere in the KB and the full migration plan; it now returns about 22,000. Nothing is hidden silently: blocking violations outside the edit are counted in `omittedViolations`, `count` still includes them, and the summary says they still block the unfiltered check. The agent's own KB writes, store-level findings and every impact diagnostic are always listed. An unscoped `kb_check` and `kibi check --staged` are unchanged.

  With `sourceFiles` and no `rules`, `violations[]` lists the violations on entities the changed symbols link to, on entities whose `.kb/` document differs from `HEAD`, on relationships with either end among those, on the checked files, and the store-level rules `branch-store-not-compiled`, `kb-consistency` and `source-relationship-parity`. The migration plan is still built from every violation and comes back as `migrationPlanSummary`; pass `includeMigrationPlan: true` for the full plan. A scoped result over 24,000 characters is cut (`truncated: true`, `truncation.hint`): advisory quality diagnostics become one `check_quality_truncated` count, then blocking violations past the budget are grouped in `violationGroups` by rule with up to 20 entity ids. New output fields: `omittedViolations`, `migrationPlanSummary`, `violationGroups`, `truncated`, `truncation`.

- f9e92c5: Each governing requirement in the `kb_search` answer now carries `why`, its recorded reason, so a question about why a rule is what it is can be answered from the record in one call.
  - `why` is `{ recorded: true, text, from }` or `{ recorded: false }`. The reason comes from the requirement's `rationale` field, then its "Why this changed" section, then a Why, Rationale or Context section, then a linked current ADR's decision; a section that says "Reason not stated" records none. `text` is at most 280 characters.
  - When the answer must shrink to its byte budget, the reason text goes after ADR excerpts and side lists, before the requirement's own facts and links.
  - The answer note and the `kibi-usage` skill say to quote the recorded reason, not a neighbouring requirement's, and to say none is recorded when `why.recorded` is false.

- 192e238: Every Kibi surface now opens a session with the same short brief: search for the recorded intent before changing behaviour, record the person's decisions with their reason, run `kibi check --staged` before finishing, and treat a request that would make a recorded requirement or decision false as a question for the person rather than a task. Claude Code, Codex, Cursor, OpenCode and ZCode add it at session start; Codex and Cursor sessions, which started silently before, now get it too. The MCP server returns it in its `initialize` instructions and `kb_status` returns it as `sessionBrief`, so an agent on a host without hooks, such as Gemini CLI or any MCP client, reads the same policy. `kibi init` also writes a managed `GEMINI.md` section that imports `AGENTS.md` (`@./AGENTS.md`), because Gemini CLI reads `GEMINI.md` and not `AGENTS.md` by default.

  Migration: none needed. Run `kibi init` again to add the `GEMINI.md` import to an existing repository; a `GEMINI.md` that already imports `AGENTS.md`, or that is a link to it, is left as it is. Turning off the `agentInstructions` setup choice skips it like the other instruction files.

  Technical summary: `kibi-agent-core/session-brief` exports `SESSION_BRIEF`, `SESSION_BRIEF_LINES` and `sessionBriefWith(hostLines)`, which puts host lines (tool prefixes, skill names, missing-hook notes) after the brief. The Claude Code session-start context is rebuilt on it and shrinks from 1,180 to 830 characters (for one linked file). OpenCode adds the brief to the system prompt when the repository root is an active Kibi workspace (`root_active` or `hybrid_root_plus_vendored`). The MCP `SERVER_INSTRUCTIONS` and the `kb_status` output schema gain the brief; the contract fixtures are regenerated. `writeAgentInstructions` reports a `gemini` outcome next to `agents` and `claude`.

- c71f2da: The MCP tool list is about 15% smaller: every input field description it advertises is now one line of at most 120 characters, and a choice among string constants is advertised as an `enum`. A field whose rule needs more words keeps its full description in the operation catalog, where the CLI and input validation use it, and in the new kibi-usage resource `operation-fields`, which `kb_skills` reads. The per-tool size test now caps each tool at 15,000 characters (`kb_upsert` at 26,000) and the whole list at 132,000. `workspaceRoot` is described in one line on every tool; its full routing rule is in `operation-fields` and the MCP reference.

  Operation specs mark such a field with `x-kibi-advertised-description`, whose value is the short description, and `advertisedInputSchema` advertises it in place of the full one.

- 2b370fe: A project can now choose a smaller MCP tool list. Every tool stays listed by default; the `core` profile lists eight (`kb_search`, `kb_query`, `kb_record`, `kb_upsert`, `kb_check`, `kb_status`, `kb_skills` and `kb_review_firm_edit`), plus `kb_plan_bootstrap` and `kb_apply_plan` while the knowledge base is still empty. Under `core`, the part of `tools/list` a model reads (names, descriptions and input schemas) is about 22,500 characters instead of about 55,000, and the initialize instructions name the operations that are not listed; each one runs through the project CLI with the same JSON input (`npx --no-install kibi <command> --input -`). Choose it with `KIBI_MCP_TOOLS=core` in the MCP server's environment, `kibi-mcp --tools core`, `"kibi": { "mcpTools": "core" }` in the root `package.json`, or `"mcpTools": "core"` in `.kb/setup.json`. The environment variable and the flag take precedence over the project setting, and `full` chooses every tool explicitly. Optional tools named in `KIBI_MCP_OPTIONAL_TOOLS` are listed in either profile.

  `kb_upsert` now advertises the 15 entity fields used to capture a requirement or decision, and its advertised input schema drops from 19,124 to 8,471 characters. The fact, symbol, test and proof fields are still accepted and validated as before; the kibi-usage resource `operation-fields` describes them.

  Codex now receives each discovery result once: Codex gives the model the serialized `structuredContent` in place of the text part, so the text part no longer repeats the data JSON for it. Cursor and Gemini CLI, which give the model only the text part, keep the copy. Set `KIBI_MCP_STRUCTURED_TEXT=embed` to keep the data JSON in the text part for Codex.

  `kibi --help` lists each command with the first sentence of its description and no longer lists the narrow routes that `skill`, `model` and an `upsert` with `dryRun: true` cover (`skills-list`, `skills-load`, `skills-read`, `semantic-advisor`, `model-requirement`, `suggest-predicates`, `validate-upsert`). It drops from 16,744 to 5,149 characters. Those commands still run, and each command's own `--help` keeps its full description.

  Technical summary: `kibi-mcp` adds `resolveToolProfile`, `knowledgeBaseIsEmpty`, `profileToolNames`, `DEFAULT_PROFILE_TOOLS` and `BOOTSTRAP_TOOLS` in `tools-config`, and `registerAllTools` and `registerConfiguredTools` take the listed names. `serverInstructions(listed)` builds the initialize instructions. Codex (`KIBI_MCP_HOST=codex` or the client name `codex-mcp-client`) joins Claude Code among the hosts that read `structuredContent`. Operation specs can mark an object schema with `x-kibi-advertised-fields` (`ADVERTISED_FIELDS`) to advertise only the named properties, and the generated field reference lists the fields left out. Output schemas are unchanged: Codex code mode renders them into types, and no host was found that gives them to the model otherwise. The `kibi-usage` `operation-fields` resource is regenerated in every host's skill copy. The MCP contract fixtures and the CLI surface fixtures are regenerated, and the tool-surface budget test caps a core list at 64,000 characters and a full list at 122,000.

- c9b4b90: Writing a requirement no longer takes a second round trip to supply its proposition ledger. The ledger's mechanical parts (claim keys, spans, source hash, logic claims) follow from the prose, so Kibi now derives them, and the writer supplies only its judgment: the status and subjects of the claims it classifies. A claim is recorded `modeled` only when the write links a fact for it, and `missing` when nobody classified it, so the KB still says which claims no one has looked at and the checks that flag unmodeled claims still apply. A ledger sent with its contract fields is still checked exactly as sent. Committed writes also return a much smaller reply.
  - `kb_upsert`, `kb_validate_upsert` and `dryRun` derive `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `logic_claims` and every `semantic_inventory` entry when the proposition-complete boundary would otherwise refuse the write and none of the four scalar fields is sent. A claim keeps the `status` and `subjects` of the write's own `semantic_inventory` entry for its `claim_key`, else the stored ledger's, else `missing`; an entry for a claim key the prose does not state is refused. The new `inventoryApplied` result field lists each claim (`claim_key`, `role`, `status`, `claim_text`, and `advisor_status` when the advisor reads a `missing` claim as `ambiguous` or `ontology_gap`).
  - Refusals now tell the writer to leave the scalar fields out instead of resending the whole contract.
  - A committed `kb_upsert` reports the advisor's verdict (readiness, lane, coverage, next tools, summary) instead of the full per-clause receipt; `kb_validate_upsert`, `dryRun` and `kb_model` mode `analyze` still return it in full.
  - The `claim-subject-missing` warning now says the requirement is recorded and names the next step, instead of reading as a failed write.
  - kibi-usage 2.49.0: the second-agent requirement recipe sends only the claims it classifies.

- 0c1c6fb: `kb_upsert` of a requirement accepts `implementedBy: [{sourceFile, symbol}]` and records the `implements` link from each named declaration's symbol in the same call. Kibi parses the file and resolves each entry to exactly one granular declaration: a function, a method as `Class.method` (or its unique bare name) or an exported constant. It reuses the stored symbol for that declaration or creates one under a free `SYM-` id. An entry that names nothing the file declares, a bare method several classes declare, a class whose behavior lives in its methods, or a whole file is refused with the candidate names, and the requirement and every symbol write are validated before anything is written. The result's `implementedBy` lists each `symbolId` and whether it was created; a dry run previews the links. Writing a requirement for existing code no longer needs a separate symbol upsert per function.
- bf3c060: An agent looking for prior intent now gets what a requirement says and why it exists in the first answer, and the edit hook shows the recorded reason before code that implements a requirement is changed. `kb_search` answers are smaller by default: graph paths and per-fact `kb_query` calls now come only with `fields: "full"`.
  - Each `kb_search` `answer.governing[]` entry carries `statement` (its `semantic_text`, else the statement its body derives, at most 300 characters). A reason taken from the requirement itself carries `said: { by, on }`: the approver from `origin.approved_by`, else the origin's kind (`human`, `agent` or `import`), and the date the origin was recorded. A migration origin names neither.
  - Breaking: without `fields: "full"`, `results[].evidence` no longer has `graphPaths`, and answer facts (governing and ungoverned) no longer carry `ask`. `moreFacts.ask`, `abstained` and `ambiguous` are unchanged. To get the old shape, pass `fields: "full"`, which also reloads complete entity bodies.
  - The shared edit snippet (Claude Code, Codex, Cursor, ZCode, and OpenCode's edit bullet) adds one `Why:` line for the lead requirement: its reason, where it was recorded, and who and when from its origin, or `Why: no reason is recorded.` The line appears once per file per session with the rest of the first edit snippet. A snippet over its 1,200-character budget now lists fewer requirements, fewer claims and a shorter reason before anything is cut, so the Why line and the follow-up calls stay in it.
  - Entity summaries in `kibi-agent-core` read up to 64 KiB of a requirement document (8 KiB for other entities) and carry `why`.
  - A requirement's reason, in the search answer and on the Why line, now comes from its `rationale` field, then its Why, Rationale or Context section, then its "Why this changed" section (then, in the search answer, a linked ADR). A line or list item that only notes a split or supersede ("Split from REQ-…", "Superseded by …") is skipped, so the reason is no longer a note about where the text came from.

### Patch Changes

- 13e1d10: `kibi check --changed` and `kb_check` with `changed: true` now run the generated-manifest check the pre-commit hook runs before the staged check, so `commitAllowed` is false when a commit would be refused for a `.kb/symbols.yaml` out of its canonical layout, a staged `symbol-coordinates.yaml`, or a symbol source that is not a regular file. The problem is listed in `messages`, and the summary no longer says "0 findings block the commit" for a refusal no finding explains.
- 8834930: `kibi check --changed <paths>` run from a subdirectory of the workspace now reads the paths from that directory, as other path options already did. A named path that is neither in the working tree nor tracked by git is now refused with an error that names it; it used to be skipped, so the check judged nothing and passed. `kb_check` with `changed: true` now passes a `sourceFiles` entry that starts with `-` as a path, where it used to be read as an option of `kibi check` (such as `--rules`), so the verdict came from a different run.
- 9e09a88: `kibi check --changed <path>` and `kb_check` with `changed: true` and `sourceFiles` accept a path whose deletion or rename is already staged. They used to refuse it as "neither in the working tree nor tracked", so the removal of firm code could not be judged by naming the file.
- e4ed60a: A refused CLI JSON call no longer tells the agent to retry it. Every KB rejection (validation failures, contradictions, firm-decision locks, missing relationship endpoints) and every refusal with its own code now reports `retryable: false`, so agents fix the input instead of resending the same call.
  - The CLI JSON route reports a thrown `KbRejection`, directly or as the cause of a wrapping error, as `OPERATION_FAILED` with `retryable: false`. An unexplained failure stays `retryable: true`.
  - `OperationError` is not retryable unless the code that throws it says so. `SOURCE_PATH_INVALID`, `SOURCE_FORMAT_INVALID`, `SOURCE_FORMAT_UNSUPPORTED`, `SOURCE_ENTITY_MISMATCH`, `DOCUMENT_PATH_REQUIRED`, `PROTOCOL_VALIDATION_FAILED` and `PROLOG_UNAVAILABLE` now report `retryable: false`. `SOURCE_MUTATION_LOCK_TIMEOUT` and `WORKSPACE_SNAPSHOT_UNAVAILABLE` stay retryable.
  - An `OperationError` from a bundled copy without a `retryable` field reads as not retryable on MCP too.

- 9e09a88: A closed requirement that no current requirement supersedes is treated as still governing in two more places: `kb_check` quotes it among the requirements the changed code implements, and `kibi signoff` lists it, with its firm-edit receipts, when its code changes. Both used to skip every closed requirement as retired.
- b23a13a: Docs and skill text now match the smaller default tool list and the shared session brief. They no longer say that every session lists all 16 MCP tools, and each host plugin's README describes what its session start now adds.
  - The `operation-access` resource of `kibi-usage`, the CLI reference, Connect an agent, the OpenCode Code Mode note and the `kibi-mcp` README say that a session lists six tools unless the `full` profile is chosen, and that the rest run through the CLI with the same input.
  - The Claude Code, Codex, Cursor and ZCode READMEs describe the shared session brief their session start adds.
  - `kibi-commit-review`'s staged-gate resource points at the `kibi-usage` Record step. It used to point at the Safe workflow section, which the core-arc split removed.
  - The landing page FAQ says `kb_check` reports how many rules it evaluated, now that the rule list appears only when a default rule did not run.

- bc2df1d: `kb_upsert` refuses a `document.path` under `.git` or `node_modules`, and reads a backslash in a relative `document.path` as a separator on every platform, so `.kb\adr\x.md` writes `.kb/adr/x.md` (as the receipt already reported) instead of a file with backslashes in its name.
- 2c2b2f6: Two installs of one Kibi release can now share an engine. The engine daemon serves every client with the same package versions, core-source digest and SWI-Prolog, so a project-local install and a second install of the same release (a global one, or a source checkout built at the release commit) talk to one daemon. Each client used to ask the daemon to load core modules such as `checks.pl` or `discovery.pl` from its own install's directory; the daemon had already loaded them from its own, SWI-Prolog refused to load a second copy, and every `kibi check` and `kb_check` in that workspace failed with "Access denied or KB locked".
  - Clients now ask the engine to load the module of the same name next to the `kb.pl` it runs, and fall back to their own copy only in a process with no `kb` module. An explicit `KIBI_<MODULE>_PATH` override in `kibi-mcp` still loads the named file; an empty one is unset, as before. `kibi-runtime` exports the goal builder as `useCoreModuleGoal`.
  - A Prolog permission error that is not a branch-store lock, an audit-journal lock or a stale snapshot now says what Prolog refused, for example "Prolog refused to redefine module discovery (Already loaded from …); this is a permission_error, not a branch-store lock". The resource is named only when it is a plain atom, and the context message is cut to one line of at most 240 characters. A term whose parts are not plain atoms keeps "Access denied or KB locked".

- bc2df1d: A request that a Kibi engine daemon refuses because it is shutting down (another client is replacing it) is sent again on a new connection, up to four attempts. The daemon refuses such a request before running it, so it is safe to retry; the request used to fail with "Kibi engine is shutting down; request was not executed". When no daemon can be reached for the retry, because the daemon is stopping rather than being replaced, that refusal is still the error reported.
- 9e09a88: A first reason written on a firm requirement recorded with "Reason not stated" (or with no reason) now needs new human words, a changed `origin.ref` or `approval_ref`, like any other change to its claim. Search credits a requirement's reason to the person who set it, so a reason the agent added afterwards used to be shown as theirs. `kb_record`'s step for a firm requirement without body context asks for the person's words with the reason.
- 6502d9a: `kb_upsert` now refuses to rewrite the recorded reason (`rationale`, which `why` sets) of a firm requirement unless the write cites new human words, as it already refused a new title or statement. The reason is quoted as the person's in search results and hook notes, so an agent's rewrite used to be attributed to the person. Giving a reason where none was recorded, or replacing "Reason not stated", is still allowed, and `kibi check` reports a hand edit of the reason as `decision-firm-edited`. A new `approval_ref` now releases an edit even when `origin.ref` is unchanged, as the guidance says. The `kb_record` step that asks for a reason now says not to pad the person's reason to reach 12 words and to cite their words as `origin.ref` instead. The same holds for a reason kept in the body instead of `rationale` (the `## Context` or `## Why` section search quotes as the reason) and for the `## Source` section that quotes the person, which an upsert used to rewrite freely; other sections such as `## Notes` stay editable.
- 4ee7ca3: A status change no longer switches off the protection of a firm requirement. `kibi check --staged` used to treat any status change, such as `closed` or `in_progress`, as a restatement and stopped gating edits of the requirement's code in the same commit; now only a new statement or a supersede does. Retiring a firm requirement or ADR (`deprecated`, `retired` and the other retired statuses), or reopening one, is now a change of its claim: `kb_upsert` refuses it without new human words in `origin.ref` or `approval_ref`, and `kibi check` reports a hand edit as `decision-firm-edited`, so a rule can no longer be deprecated, rewritten and reopened without the person.
- d5b01c4: Host hook fixes:
  - Cursor stays quiet in a workspace that never adopted Kibi: no session-start advisory, no `.kb/` warning, no state written. A window opened on a subdirectory of a Kibi project now belongs to it.
  - Cursor counts in-place shell edits (`sed -i`, `>`, `tee`) as source edits, and the stated-rule note and capture template follow such an edit.
  - Shell edits run through `bash -c "..."` (string or argv form) are counted on every host.
  - Codex keeps edited paths workspace-relative, so the `kb_check` the hook suggests clears its Stop reminder after an edit by absolute path.
  - OpenCode counts a rule recorded through the CLI (`kibi record`, `kibi upsert`) or through a Kibi MCP server under any server key, so it no longer asks to record a decision that was recorded.
  - Rule detection no longer reads bug reports ("the bug where users have to click twice"), pasted errors, hindsight ("we should never have shipped this"), indirect questions and single-quoted phrases as a rule.
  - `kb_record` and requirement `kb_upsert` spell out the steps left before `kb_check` passes in the text result, for hosts that show the model only text (Cursor, Gemini CLI).
  - The kibi-usage skill says how to read its resources (`resources/<name>`), and the managed AGENTS.md section points a stated rule at `kb_record`.

- f7ce869: A project upgraded from an older Kibi, whose branch store still sits at the old literal path, can now migrate it by applying the plan `kb_status` previews. Before, `kb_apply_plan` could not run that plan: the MCP server refused every engine-backed tool while the old store was attached, and the plan's migration action left out the approval hash `kibi branch migrate --apply` requires. A plan that leaves the legacy migration unapproved is now refused, and a store that changed after its preview is not moved.

  The `legacy_branch_storage` migration action now carries `--approval-hash` from the migration preview in its argv and evidence, so a changed legacy store changes the plan hash; it is only offered for a same-identity move onto a free hashed path, otherwise the plan shows a blocked operator action. `kb_apply_plan` refuses a plan while a legacy store is attached unless the plan is a migration plan approving that action, runs the legacy migration before other approved actions, and opens without the engine on the MCP server so the migration can run first.

- 05f219f: A branch whose KB store still sits at its old literal path is no longer wedged by running an ordinary command before `kibi migrate`. Every engine-backed command (`kibi query`, `kibi check`, `kibi search`, `kibi gaps`, `kibi coverage`, `kibi prove`, `kibi engine status` and others) started the KB engine, which serves only the new hashed store path: it created an empty store there, answered from it (queries returned nothing, checks passed), and left two stores that `kibi migrate`, `kibi sync` and `kibi query` then refused as ambiguous until the empty one was deleted by hand. These commands now stop with a message to preview the migration with `kibi migrate` and apply it with `kibi migrate --apply-safe <planHash>`, the engine itself refuses to open a branch whose only store is a legacy one, and `kb_apply_plan` over MCP no longer opens the session engine before the plan's legacy migration has run. `kibi status`, `kibi doctor` and `kibi migrate` keep working, and `kibi doctor` now recommends `kibi migrate` instead of `kibi branch recover` for a legacy store.

  The plan `kibi migrate` previews for a legacy store no longer also schedules a branch store recovery, which used to rebuild the store the legacy migration had just moved.

- bc2df1d: Fixes around the MCP tool profiles and workspace routing:
  - Under the `core` profile, a result step that names an unlisted tool (such as `kb_status` asking for `kb_plan_bootstrap`) now says how to run it through the project CLI.
  - A `KIBI_MCP_TOOLS`, `kibi.mcpTools` or `.kb/setup.json` `mcpTools` value that names no profile (`default`, `minimal`) is named on stderr instead of silently listing every tool.
  - A write sent with a `workspaceRoot` the server cannot reach fails with an error instead of writing to the server's own workspace.
  - The managed agent instructions name `kb_review_firm_edit`, and the connect-an-agent page describes the full-by-default tool list.

- 03b7db4: A `kb_upsert` that links to an entity the KB does not hold yet is now refused as a rejection that says how to fix the payload, instead of a generic operation failure. `kibi prove` on a selection with no proof-bearing test now reports "no proof-bearing tests selected" and exits 0 even when proof integrations are not configured yet.
  - `kb_upsert` and `kb_validate_upsert` turn the store's missing source or target endpoint into the `RELATIONSHIP_ENDPOINT_MISSING` rejection. The message names the missing entity and its role, and says to create it first or write both entities in the same `kb_apply_plan`. Telemetry counts it as `rejected`, not `error`. A missing entity outside a relationship stays an ordinary failure.
  - `kibi prove` selects tests before it reads `.kb/proof/integrations.json`, so the missing-configuration error appears only when a selected test needs an integration.

- f2cc77b: Pending-source receipts now record the branch they were written on, and `kibi sync` no longer fails on a receipt from another branch whose file is absent from this branch; an untracked file that is present is still compiled on every branch. Before, the receipts folder was shared by every branch, so after an entity file was committed on one branch and another branch was checked out, sync failed with "Pending source is missing" until `kibi branch recover --apply`. Receipts written before this change name no branch and are still checked on every branch.
- 17eb27a: KB schema 19: the new blocking `quantity-duplicate` rule catches one quantity stated under two names. Two active value facts, each grounded by a current requirement, state one quantity when their values are equal and comparable (numbers other than 0 and 1 after unit canonicalization, or sets of at least two members), their requirements are implemented in one source file, and a shared implementing symbol, a proof value source that implements the other requirement, or property keys or claim texts sharing half their words tie them. A value changed under one name used to leave the other stale with every check passing. A value fact can list the other's `subject_key.property_key` under `distinct_from` when the two are different quantities, and an entry that names no active value fact is reported. `kb_upsert` warns on a write that states a twin's quantity, on a requirement write that grounds one, and on a write or dry run that moves a value away from a twin still stating the old one. `kibi migrate` upgrades to schema 19 without rewriting anything and lists each pair as a `quantity_duplicate_review` action; until the upgrade runs, a KB on an older schema skips the rule.
- bc2df1d: `kb_record` treats an id as taken when any Markdown document under `.kb/requirements` (at any depth, under any name) holds it in its front matter, not only `.kb/requirements/<id>.md`. A requirement written by hand in a subdirectory and not synced yet is no longer shadowed by a second file with the same id.
- 9e09a88: `kb_record` no longer reports a failure after the requirement was written as retryable. When a later step fails, the error names the written requirement and says not to run `kb_record` again, so a retry does not record the same rule twice under a new id.
- 9e09a88: `kb_record`'s step for a requirement without enough body context can now be followed when the person gave a short reason. A new `origin.ref` replaces the requirement's Source section with the person's new words, where it used to keep the old quote, so citing their words clears the finding. On a firm requirement whose reason is the person's, the step asks for their words as `origin.ref` together with the fuller reason, since the reason is not rewritten in place without them. Separately, re-sending a requirement body whose statement the file already holds no longer replaces a `semantic_text` that was written apart from the body (for a firm requirement, a byte-identical resend used to be refused); the statement is restated only when the sent body states something new.
- 1ca560b: Write-path fixes for `kb_record` and `kb_upsert`:
  - The `claim-subject-missing` step a requirement write returns is accepted as it comes once its `<subject_key>` is filled in. It now sends partial inventory entries (`{claim_key, status, subjects}`), so a title that is itself a rule (as `kb_record` writes it) no longer moves the ledger off the statement or drops a second claim. Partial entries are always completed from the requirement's prose, and full entries that are valid over the stored `semantic_text` are written with it.
  - A requirement update with a new `document.body` that states something else now records that statement as `semantic_text`, so the claims Kibi checks no longer stay on the old statement.
  - The warning that a requirement "was written without a semantic inventory that matches its statement" counts the write's relationships, which live in the relationship shards, so a modeled claim with its `requires_property` link no longer triggers it.
  - `kb_record` succeeds when the commit-gate verdict fails after the write (a workspace without git, for example): it returns the write with `verdictError` instead of a retryable error, so a retry no longer records the rule again as `-2`.
  - `kb_record` takes the next `-N` id when a requirement file with its derived id exists but sync has not compiled it, instead of overwriting that file. A derived id keeps at most 80 characters of the statement's words.
  - `kb_upsert` refuses an id made only of dots, or longer than 200 bytes, with `VALIDATION_FAILED`.
  - `kb_upsert` refuses a write into an existing Markdown document without an `id` (sync derives that entity's id from its path and title) with `SOURCE_ENTITY_MISMATCH`, unless the store already reads the written entity from that file. Before, the other entity was replaced and dropped at the next sync.
  - On MCP, a refused write (a contradiction, an unsafe id, a missing endpoint, a firm decision) now answers with the same `OPERATION_FAILED` error envelope as the CLI JSON route, with `retryable: false`, instead of plain text.
  - The KB merge action fails when it cannot list the open pull requests (a token without `pull-requests: read`) instead of passing with nothing to do; a push refused for another reason than a moved branch is reported with git's error and not retried; and repeated runs in one clone no longer append duplicate lines to `.git/info/attributes`.
  - `kibi prove --requirement` also selects the tests the requirement links with `verified_by`, which is how `kb_record` links a test; before, such a test was proved only with `--test`.

- 6ee3801: No user-visible change. Unused internal helpers that no command, tool or hook called any more are removed, with the tests that only exercised them.

  Removed: `copySyncCache`, `extractFromRelationshipShards`, `flattenRelationships`, `termVariables`, `manifestRelationships`, `assertRuleSchemaArity`, `getInvalidTypeError`, `buildQuerySummaryText`, `getKbEvidencePaths`, `getVolatileArtifactPatterns`, the deprecated `resolveDefaultBranch`, `readKbManifestOrDefault` and `DEFAULT_SYMBOLS_PATH` in `kibi-cli`; the deprecated `loadEnvFile` and `getEnvFileName` in `kibi-mcp`; `pushEventHintIfKind` in `kibi-opencode`. None of them is part of a package's public exports.

- 0ade10f: `kb_search` now orders results with equal scores by type and id in code-unit order, the same on every machine. It used the process locale, so two machines could list tied results in a different order (a Czech locale, for example, sorts `ch` after `cz`).
- 8b447e7: The `nextActions` a value fact write lists for its sibling requirements now carry ready inputs. A `default` or `exploratory` sibling gets a `kb_upsert` input with its `type`, `id`, `title` and `status`; it used to hold only the id, which `kb_upsert` rejects. A `firm` sibling now gets a `kb_query` of the requirement instead of a `kb_upsert`, since the person decides on it before anything touches it.
- 9e09a88: `kb_upsert` and `kb_validate_upsert` of a value fact now spell out, in the result text, the required step for each other requirement on the same quantity (for a firm one, asking the person). They used to be only in `nextActions`, which hosts that show the model just the text never passed on.
- c4b98c1: A branch store snapshot no longer holds the same triple twice. SWI-Prolog's rdf_db can still hold reindexed triples its garbage collector has not reclaimed, and a snapshot written at that moment saved each of them twice. Every later load of the store (a new engine, a restarted daemon, `kibi check` in another process) then saw the second copy, which showed up as superseded `kb_search` answers, `strict-fact-shape` reporting several value fields on one fact, doubled relationships and fields missing from entities, and came and went with garbage-collection timing. The engine now holds rdf_db's background collector while it writes a snapshot, and collects and optimizes the store first; when that cannot finish within about a second it keeps the journal instead of writing the snapshot and says so on stderr.

  A store that an earlier release already saved with duplicates is repaired the first time an engine attaches it: the engine keeps one copy of each duplicated triple, rewrites the snapshot, prints `kibi: repaired branch store ...` on stderr and records the repair in the store's `.kibi-store-repair.json`. For seven days after a repair `kb_status` lists it as a `branch_store_repaired` notice and `kibi doctor` shows the Branch store check as a warning, so answers given before the repair can be rechecked.

- 7309a89: `kb_upsert` now refuses a fact write that makes two current requirements grounded on the fact contradict, naming every pair, as it already refused a requirement write. Changing one requirement's value fact used to be accepted even when a second requirement on the same quantity could no longer hold. A contradiction the KB already held does not block an unrelated edit of the fact, and the dry run refuses the same write. `kb_apply_plan` (and any batched commit) now runs the contradiction check once after every step, so a fact and the requirement it would conflict with can change together. A value fact write that changes the value, or creates the fact, returns `siblings`: every other current requirement grounded on the fact or on another fact of the same quantity, with its title, firmness, value and claim text, and `statesOldValue` when the claim still states the value from before the write. Each sibling is also the first warning lines and a required `nextActions` entry, so an agent updates or asks about it before stopping.
- b90eb32: Symbol coverage now reports a production symbol whose `sourceFile` no longer exists in the workspace as `uncovered` with the `source_missing` gap. Before, `kb_coverage` and `kibi coverage --by symbol` counted such a symbol as fully covered when its requirement and test links were complete, so a deleted or moved file went unnoticed until the next sync.
- 9873d16: `kb_upsert` fixes for `implementedBy`, partial inventories and recorded reasons:
  - MCP `kb_upsert` now runs the same entry point as `kibi upsert`, so `implementedBy` entries record their `implements` links over MCP too, and an entry that resolves to no declaration is refused with its candidates. Before, the MCP tool accepted the field, wrote the requirement and dropped the links without a warning.
  - A requirement write may send `semantic_inventory` entries as `{claim_key, status, subjects}` for the claims it classifies, as the refusal text and the `kibi-usage` skill describe; Kibi fills in the rest of each entry from the prose. Before, schema validation refused such entries before the inventory was derived.
  - A Context section that names who asked and the source before "Reason not stated", or a `rationale` that says so, now counts as no recorded reason: search answers mark `why` as not recorded and `kb_upsert` adds its missing-reason note. Before, only a section that started with those words did.
  - `implementedBy` records one link when two entries name the same declaration (another spelling of the path, or `Class.method` and its bare method name), and reuses a stored symbol recorded under either name. A name with non-ASCII letters gets a non-empty symbol id, and a taken id gets a numbered one instead of a refusal. The refusal's candidates are the declarations `kb_upsert` accepts as granular links, now including exported constants and types.
  - The `kb_upsert` result with `implementedBy` counts the symbol writes in `created` and `updated` and lists `.kb/symbols.yaml` in `sourceWrites`. A failed symbol write keeps the failure's error code and retryability, and a failed rollback under a refused write is no longer reported as retryable.

- 1d99b47: kb_upsert now says when a requirement it writes records no reason. Creating a human- or agent-authored requirement, changing its statement, or changing a fact value it is grounded on, while it has no rationale, no Why, Rationale or Context section and no linked ADR, adds a note asking for the person's own words and saying not to write a reason of one's own. When a fact value changes under a requirement that does record a reason, the note quotes that reason and asks whether it still holds. The `rationale` field description now says to send it in the same write whenever the person gave a reason.
- 7a33a36: kb_upsert no longer overwrites another entity's document: a `document.path` naming a file that already holds a different entity is refused with `SOURCE_ENTITY_MISMATCH` (before, the other entity silently disappeared from the sources and its links dangled). Entity ids must be file-name-safe (no whitespace, control characters or path separators), and a requirement that `supersedes` itself is refused.
- 9836469: A workspace env file (`.env.kibi` or the legacy `.env`) can no longer set a process variable that makes Kibi's engine load code, such as `OPENSSL_CONF`, `_JAVA_OPTIONS` or `RUSTC_WRAPPER`. Outside the `KIBI_JEV_*` provider settings, a workspace file may now set only keys named like a provider secret or setting (ending in `_API_KEY`, `_KEY`, `_TOKEN`, `_SECRET`, `_PASSWORD`, `_MODEL`, `_ORG`, `_ORG_ID`, `_ORGANIZATION`, `_PROJECT`, `_PROJECT_ID` or `_REGION`); every other key is ignored. That includes provider endpoints such as `TYPESAFE_BASE_URL`, which would let a cloned repository receive the API key you keep in `~/.config/kibi/env`. Ignored Kibi and process keys are named on stderr without their values; a line that is not a plain variable name is only counted, a legacy `.env` no longer announces an application's own settings, and a quoted value may span lines, as a PEM key does. Set other variables in the process environment or `~/.config/kibi/env`.
- cd1a115: Workspace env files can no longer change what Kibi runs or loads. The project `.env.kibi` (or the file `KIBI_ENV_FILE` names) and the legacy `.env` come with the checkout, so a cloned repository could set `KIBI_NODE_PATH` and have the next engine command run a file of its choosing. The CLI and the MCP server now apply only provider secrets (keys outside the `KIBI_` namespace, such as `TYPESAFE_API_KEY`) and provider settings (`KIBI_JEV_*`) from those files.
  - Every other `KIBI_*` key in a workspace file is ignored: executable and module paths (`KIBI_NODE_PATH`, `KIBI_SWIPL`, `KIBI_KB_PL_PATH`, `KIBI_<MODULE>_PATH`), runtime and log locations, `KIBI_ENV_FILE`, workspace and branch selection, proof commands and safety switches.
  - Process variables are ignored there too: `PATH`, `HOME`, `TMPDIR`, `SWI_HOME_DIR`, shell and editor variables, and the `NODE_*`, `BUN_*`, `LD_*`, `DYLD_*`, `GIT_*`, `SSH_*`, `XDG_*`, `PYTHON*`, `SWIPL*` and proxy families, in any letter case.
  - Each command names the ignored keys once on stderr, never their values; the bootstrap result lists them as `keysIgnoredFromProject` and `keysIgnoredFromLegacy`.
  - The user file `~/.config/kibi/env` and the process environment are trusted and still apply every key. Move any other setting from `.env.kibi` or `.env` there.
  - `isWorkspaceEnvKeyAllowed` (exported from `kibi-cli/env-bootstrap` and `kibi-runtime`) is the single policy both entrypoints use.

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
- Updated dependencies [36bca6a]
- Updated dependencies [da9818c]
- Updated dependencies [4e808b8]
- Updated dependencies [8386b5c]
- Updated dependencies [0fef7b0]
- Updated dependencies [ca23e5f]
- Updated dependencies [6ef8bd9]
- Updated dependencies [d5b01c4]
- Updated dependencies [90154bb]
- Updated dependencies [c180e2d]
- Updated dependencies [95c1d4b]
- Updated dependencies [ccda902]
- Updated dependencies [03b7db4]
- Updated dependencies [34a1be8]
- Updated dependencies [fb98b63]
- Updated dependencies [2725748]
- Updated dependencies [17eb27a]
- Updated dependencies [1ca560b]
- Updated dependencies [9e09a88]
- Updated dependencies [23e7ed7]
- Updated dependencies [0f2ab5b]
- Updated dependencies [5c0f71b]
- Updated dependencies [3ff13d0]
- Updated dependencies [9ec5f72]
- Updated dependencies [f9e92c5]
- Updated dependencies [be9cc7c]
- Updated dependencies [192e238]
- Updated dependencies [bc2df1d]
- Updated dependencies [2be11a1]
- Updated dependencies [c71f2da]
- Updated dependencies [2b370fe]
- Updated dependencies [c4b98c1]
- Updated dependencies [7309a89]
- Updated dependencies [9836469]
- Updated dependencies [da2a7d9]
- Updated dependencies [b90eb32]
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
  - kibi-core@0.34.0

## 3.28.0

### Minor Changes

- 2b978c6: A requirement a person approved now needs evidence. Until now only a firm requirement got a default evidence floor, so an agent's requirement that a person approved (`origin.approved_by`) without stating `firmness` had no floor at all: `kibi check` passed it at `asserted` or `unverified`, while the `evidence-floor` suggestion told agents that approval was what made a requirement need evidence. This is KB schema 15: run `kibi migrate --yes`.
  - `evidence-floor`: with no `required_evidence` and no `firmness`, `origin.approved_by` gives a requirement the `tested` floor. Coverage rows report it with `evidenceFloor.source: approval`. An explicit `required_evidence` still wins, and an explicit `firmness: default` or `exploratory` keeps an approved requirement without a floor.
  - `kibi migrate` (KB schema 15) records `required_evidence: asserted` on every current approved requirement that has no passing proof path, the same way the schema 11 upgrade did for firm requirements, so an upgraded repository passes `kibi check`. Each pin sits in the requirement's front matter: remove it once the requirement has an end-to-end proof. Requirements whose proof has passed keep the `tested` floor and are listed.
  - New blocking check rule `agent-requirement-unapproved-implemented`: a current `priority: must` requirement an agent wrote (`origin.kind: agent`) that production symbols implement must be approved by a person (`origin.approved_by`) within 14 days of being written. The age comes from authored data only: `origin.recorded_at` (every `kb_upsert` write records it), else a `created_at` the requirement's front matter states. A requirement with neither counts as older. The `created_at` sync fills in for a document without one is not read, so the verdict is the same on a fresh clone, in CI and after `kibi sync --rebuild`. Have a person review it and record the approval, or fix or downgrade the requirement. The rule reads `priority` the way coverage does, so `p0-must` counts as must here too.
  - `kb_upsert` writes a `created_at` passed in `properties` to the entity's front matter instead of keeping it only in the store, and `kibi sync` re-imports a document whose authored `created_at` changed (before, only `kibi sync --rebuild` picked up the edit).
  - `kibi report` and `kibi check` say when a floor comes from an approval. The `kibi-usage` skill's evidence floor section describes the approval floor and the new rule.

  Migration: after `kibi migrate --yes`, review the `required_evidence: asserted` pins it added. The upgrade also lists the current must requirements an agent wrote that no person approved and that are older than 14 days by `origin.recorded_at` or `created_at`, or record neither (requirements written by hand with `origin.kind: agent` and no dates, for example). From schema 15 `kibi check` fails on each of them that production code implements, so have a person review them and record `origin.approved_by`, or lower their priority. Run `kibi check` to list the implemented ones.

- 69652cc: Subject facts are domain definitions again, and requirements whose prose nobody modeled now meet on the subjects they talk about. Kibi cannot compare two prose claims, but once each claim names its subject, every requirement about that subject is listed in one place, and a writer sees the others before relying on either.
  - Each unmodeled normative, condition, exception or definition claim in a requirement's `semantic_inventory` names the subjects it is about under `subjects`. `kibi check` blocks a claim that names none (`claim-subject-missing`) and a claim that names a subject no active subject fact defines (`claim-subject-undefined`).
  - A subject fact needs a definition as its body: at least 8 words saying what the subject is in the product and what it is not (each Chinese or Japanese character counts as a word), not a restatement of its title or key, with at least 3 words of its own beyond them and function words, and not a template that 3 or more subjects repeat with only the key or title changed (`subject-definition-missing`).
  - Two facts with the same `subject_key`, and two subjects whose keys and titles read as one, are reported (`subject-duplicate`): keys that differ only by a simple plural (`report.export`, `report.exports`) count as one. An ancestor and its descendant (`report_export` and `report.export.pdf`), siblings under different parents (`web.drawing.view` and `mobile.drawing.view`) and a pair either fact relates through `distinct_from`, `part_of` or `kind_of` are not reported.
  - Kibi never invents a definition. A subject that bootstrap, `kb_model` or `kb_compile_intent` creates gets a body that says so: `Definition not stated:`, where the subject is named, and who could define it. Such a body never replaces an authored definition, and recorded gaps are not reported as a shared template. The older bootstrap body (`Subject <key>, shared by the requirements bootstrap planned from ...`) is read as the same recorded gap, so a new generated body may replace it.
  - Subjects nest: a dotted key sits under its nearest defined prefix, and `part_of` and `kind_of` add broader subjects. A subject that names itself under `part_of`, `kind_of` or `distinct_from`, or a chain of broader subjects that leads back to where it started, is reported (`subject-hierarchy-invalid`).
  - The subject rules apply from KB schema 16: a KB on an older schema is not blocked by them until `kibi migrate` upgrades it, and the text `kibi check` output on such a KB starts with a note to run `kibi migrate`.
  - `kb_query` with `factKind: subject` and a `subjectKey` returns the subject's domain view: its definition, broader and narrower subjects, the subjects it is distinct from, and every current requirement, claim and scenario about it or a narrower subject. The prose claims nobody modeled are listed separately under `unmodeledClaims`. The view is built from one index per KB state and stays finite when subjects nest in a cycle; a subject in a cycle with it is listed as broader, and its requirements and claims are in the view, since `kibi check` pairs them.
  - `kb_upsert` of a requirement lists the other requirements on each subject its claims name, a narrower or a broader one, in one query; suggests existing subjects for a claim that names none (a subject whose title only restates its key is shown by its key alone); and warns when a `pair_reviews` entry names no current requirement. A new subject fact is warned when it lacks a definition, repeats an active subject's key, reads like an existing subject by the same measure `subject-duplicate` uses, names itself under `part_of`, `kind_of` or `distinct_from`, or closes a cycle of broader subjects with the subjects authored in the workspace (`subject-hierarchy-invalid`).
  - `claim-subject-undefined` says plainly when a subject's `part_of`, `kind_of` or `distinct_from` names a subject no active subject fact defines.
  - KB schema 16: `kibi migrate` suggests a subject for each unanchored claim only when the match is clear: the claim's subject phrase names one of the subject's key segments, the claim names every key segment, or it shares two or more words with the key and title (identifiers such as `exportCsv` or `export_csv` count as their parts), the subject has a valid definition, and no other subject scores as high. It writes the suggestion only when the action is approved by id, inserting only the entry's `subjects` lines; the edit keeps CRLF line breaks, a byte order mark, comments and key order, finds the entry wherever `claim_key` sits in it, quotes a key YAML would read as something else, and is refused unless it reads back with only that entry's `subjects` added. Ties, single-word matches, subjects without a definition, claims no subject matches, missing definitions and duplicate subjects are listed for review.
  - The usage and decision skills tell agents to anchor claims and to read a subject's domain view before writing a requirement on it.

  Migration: run `kibi migrate` to see the plan, then `kibi migrate --yes` (or `--apply-safe <hash>`). The upgrade writes `Definition not stated: ...` as the body of a subject fact that has no body at all, the same note bootstrap writes, and never replaces an authored body. It writes no claim subjects, definitions or duplicate merges: `--yes` and `--dry-run` print how many claims have a suggested subject to approve, how many a person anchors by hand, and how many subject definitions, duplicates and hierarchy problems need review (`subject_definition_review`, `subject_duplicate_review`, `subject_hierarchy_review`), and after the upgrade `kibi check` reports them as `claim-subject-missing`, `subject-definition-missing`, `subject-duplicate` and `subject-hierarchy-invalid` until they are fixed. Approve a suggested anchor with `kibi migrate --apply-safe <plan hash> --approved-action claim-subject-anchor-<REQ>-<CLAIM>`; an anchored claim then meets the other requirements on its subject, so `kibi check` usually reports the pair as `related-requirement-unmodeled` until the claims are modeled or a `pair_reviews` verdict settles it.

- d03f778: A must requirement written from now on states the behaviour it promises as a success scenario on its subjects, so a prose requirement that quietly contradicts a modeled one is refused by `scenario-feasibility` instead of passing unnoticed.
  - New blocking rule `must-positive-scenario`: a current must requirement needs an active scenario with `expects: success` that it links through `specified_by` and that `assumes` a `property_value`, predicate or rule fact (not the subject fact itself) on one of its subjects or a narrower one. The finding says which part is missing: the requirement names no subject yet, it names a subject no subject fact defines (define it first), no success scenario specifies it, or its success scenarios assume nothing on its subjects.
  - KB schema 17: `kibi migrate --yes` records every current must requirement in `.kb/manifest.json` (`positiveScenarioAcknowledged`). Those stay exempt; no scenario is written for them, because Kibi never invents the behaviour a requirement promises. Only must requirements written after the upgrade are judged.
  - `kibi-usage` and `kibi-decisions` tell agents to write the success scenario for a new must requirement and to ask the person which rule holds when feasibility refuses it.

- a32763c: Requirements that Kibi cannot compare are no longer let through unexamined: a requirement whose rule claims stay unmodeled is blocked against every current requirement it pairs with until the claims are modeled or a checkable verdict settles the pair.
  - `related-requirement-unmodeled` now covers `ontology_gap` and `ambiguous` rule claims as well as `missing` ones, and pairs requirements through a shared subject as well as a `relates_to` edge, in either direction. It no longer requires the other requirement to be modeled with strict facts.
  - New requirement property `pair_reviews`: a verdict on a pair (`no_conflict` with `separated_by`, `interacts` with `resolved_by`, or `conflict`) keyed by the claims it covers (`claim_key`), so it goes stale when an unmodeled claim it does not name appears. A `payload_hash` on a claim is accepted and ignored. A verdict counts only while a `relates_to` edge links the pair. `resolved_by` names a scenario either requirement is `specified_by`, a fact either links, a third current requirement, or a `condition` or `exception` claim key of either, never the two requirements themselves. A `conflict` never settles a pair. On a pair with a must or firm requirement, a verdict whose `origin` is missing or not `kind: human`, or that sits on a requirement an agent wrote, counts only with `origin.approved_by`.
  - One finding per requirement and problem: it lists the requirements the claims pair with (the first 8, then how many more), so a subject shared by many prose requirements no longer floods `kibi check`. The finding also names a `pair_reviews` `with` that is no current requirement (a misspelled id settles nothing), and a `missing` claim whose role states no rule (model it, set it to `ontology_gap` with a reason when no predicate can state it, or review it; `nonlogical` is accepted only for `rationale`, `example` and `subjective` claims). An `interacts` verdict whose `resolved_by` names one of the pair itself, or something that is not a current requirement, a scenario or fact either links, or a condition or exception claim of either, is told which entry was rejected and why.
  - The domain rules follow the KB schema: `claim-subject-missing` and `claim-subject-undefined` apply from schema 16, and the pair semantics from schema 18; below 18 the earlier `related-requirement-unmodeled` rule still runs.
  - KB schema 18: `kibi migrate` writes nothing for this step (a verdict is a judgement Kibi does not make); it reports how many current requirements have unmodeled rule claims and points to `kibi check` for the pairs.
  - The proposition plan no longer suggests `kb_upsert` as a way around the contradiction review.
  - `kibi-usage` and `kibi-decisions` explain how to model or review a reported pair and that a person approves an agent's verdict.

### Patch Changes

- f180c7e: Fixes found while testing the release:
  - `kb_upsert` now warns when it writes a requirement whose document has no semantic inventory matching its statement. The staged gate's message for such a requirement now says what happens: `kibi sync` refuses it in every workspace that synced before, even where `kb_upsert` already compiled it into the local store.
  - Text `kibi check` prints each violation's suggestion. It shows the first sentence of the suggestion, never cut at an abbreviation such as "e.g."; `--fix` shows all of it.
  - A JSON route (`--input -`) that fails prints its error once, in the result on stdout. stderr carries a single pointer line, `Error [CODE]: see error.message in the JSON result on stdout`. The difference between `kibi check --format json` (`{"structuredContent": ...}`) and `kibi check --input -` (the result envelope) is now documented in the CLI reference.
  - `validate-upsert` accepts `plannedFacts` and `document`, as `kb_upsert` does.
  - Diagnostic usage records detect the host the same way usage telemetry does, so non-Claude hosts are no longer reported as `unknown`.
  - `kibi skills validate` reads the Kibi fields that the Claude Code and ZCode skill bundles nest under `metadata:`. Run from a subdirectory of a Kibi workspace, it resolves a relative path against the directory you ran it in, not the workspace root.
  - The staged gate's semantic inventory message no longer says `semantic_text` "is set" when the document states none: the prose comes from its front matter value or, without one, its body statement.
  - Hints that pointed to the `semantic-advisor` CLI route for a requirement analysis now name `kibi model`, which accepts `requirementId` and `mode`.
  - The engine daemon is replaced when the Prolog core it loaded differs from the client's, even when the version numbers are the same. The daemon's identity now includes a digest of the core's Prolog sources.
  - A cancelled engine request that is already running no longer runs on until the query timeout: the daemon stops its Prolog session, and the next request restarts the session. The same happens when the request's client disconnects. The timeout message now says the session was stopped, instead of telling you to stop a wedged engine.
  - Clients that start together while a daemon is being replaced retry their handshakes on a new connection. Before, one of them could fail with `Kibi engine is shutting down` or `EPIPE`.
  - The Cursor setup and CLI fallback messages, the always-on `kibi-workflow` rule and the Cursor README describe the project-local CLI JSON routes as an equal peer of MCP, matching the bundled skills; the rule no longer says to avoid the CLI when MCP tools are visible.
  - `kibi-usage` corrects the `kibi signoff --questions` usage and the `kb_model` CLI mapping. It also explains that a success scenario written before its requirement reports `scenario-feasibility-unknown` until the requirement is written.
  - A `kb_upsert` that renames a requirement (a changed `title`) or clears its `text_ref`, without resending its proposition ledger, keeps the stored claims and the subjects they name when the ledger reads `semantic_text`. Before, the store dropped them until the next `kibi sync` while the file kept them, so `kibi check` meanwhile reported the requirement as about no subject (`must-positive-scenario`) or hid its `related-requirement-unmodeled` pairs.
  - `agent-requirement-unapproved-implemented` can no longer be silenced with a date. `kb_upsert` refuses a requirement whose `created_at` or `origin.recorded_at` is not an ISO 8601 date (`yesterday`, `2026-13-45T00:00:00Z`, `2026-02-30`) or lies more than a day in the future. A hand-edited document with such a date counts as older than the grace period, and the finding names the date and why it was not used (evidence `sinceProblem: not-a-date` or `future`) instead of "since its created_at yesterday".
  - `kibi migrate --yes` counts the blocking findings of a plain `kibi check` in its closing `kibi check reports N blocking finding(s)` line, so N matches what `kibi check` then reports (it used to count only the rules schemas 15-18 added and missed, for example, `agent-requirement-unapproved-implemented`).
  - `kibi migrate` text output labels its counts: the `Plan status` line gives the total number of actions (the JSON `actionCount`), and the `Remaining plan` line after `--apply-safe` splits its total into migration and quality backlog actions. The schema 18 note says it counts requirements with unmodeled rule claims, of which `kibi check` reports only those that pair with another requirement and no verdict settles.
  - `kb_upsert` warns when a requirement's `pair_reviews` entry names, in `with`, a current requirement that shares no subject with it and has no `relates_to` edge to it: `kibi check` never pairs the two, so that review settles nothing.

- 37de7f9: Usage telemetry now records a skill loaded through `kibi skills load`, `kibi skills-load`, `kibi skill` with `action: "load"` or MCP `kb_skills`, so later operations in that workspace report `skill_loaded_before`. Before this, only host hooks marked a load. The mark belongs to the workspace root that answered the call: the CLI resolves it from the directory it runs in, and the MCP server uses the workspace it serves (a call routed to another workspace is recorded by that workspace's server), so a server started in a home directory no longer marks every repository below it. A mark counts only for its own workspace root, not for directories below it. Only the workspace path's hash is stored.

  `kibi-usage`: a payload rejected twice with a typed error is not resent; the agent fixes the rule and field the error names, or follows `nextActions`. The relationship direction table adds `requires_predicate`, `requires_rule`, `assumes`, `depends_on` and `exempts`, and explains `relationship_source_mismatch`.

- Updated dependencies [2b978c6]
- Updated dependencies [69652cc]
- Updated dependencies [d03f778]
- Updated dependencies [f180c7e]
- Updated dependencies [a41e366]
- Updated dependencies [6aa2db2]
- Updated dependencies [37de7f9]
- Updated dependencies [9d5aac1]
- Updated dependencies [a32763c]
  - kibi-core@0.33.0
  - kibi-runtime@2.32.0
  - kibi-agent-core@0.14.0

## 3.27.1

### Patch Changes

- e4145f7: The MCP server reads a KB dependency of another workspace only where it would route a normal call. A `kb` read with a `workspaceRoot` other than the server's own is refused when workspace routing is off or that workspace is neither a worktree of the server's repository nor under the client's roots or `KIBI_MCP_ROUTABLE_ROOTS`. Technically: `WorkspaceRouter.routeKbDependency` resolves its base workspace through the same enabled and `isRoutable` checks as `route`.
- Updated dependencies [3cce94f]
- Updated dependencies [e4145f7]
- Updated dependencies
  - kibi-agent-core@0.13.1
  - kibi-core@0.32.1
  - kibi-runtime@2.31.1

## 3.27.0

### Minor Changes

- 8263dea: A project can now read the KB of another repository it depends on, such as a library or a service it calls. Declare the repository and a tag, branch or commit in `.kb/dependencies.json`, pin it with `kibi deps lock`, and reads named with `kb` (MCP) or `--kb` (CLI) answer from that repository's own KB at the pinned commit. The dependency's KB is a read-only copy in a shared cache outside the repository: it never mixes with the project's KB, never slows its own checks, and can stay on an older KB schema (6 or later) until its owners upgrade.
  - New `kibi deps lock [names...]` (with `--update`), `kibi deps fetch` and `kibi deps status`. The lock file `.kb/dependencies.lock.json` records each commit and its KB schema; `status` exits 1 when a dependency needs locking.
  - `kb_search`, `kb_query`, `kb_status`, `kb_find_gaps`, `kb_coverage` and `kb_graph` accept an optional `kb` argument; the CLI commands `search`, `query`, `status`, `find-gaps`, `coverage` and `graph` accept `--kb <name>`, and their `--input` JSON routes accept `kb`.
  - Over MCP, a dependency read runs in its own routed child server, so the attached project's server and store are untouched. Write tools take no `kb` argument and refuse a call that names one, so a dependency is never written and a write meant for it never lands in the project's KB.
  - A dependency read ignores `KIBI_BRANCH`, which names a branch of the project, not of the dependency's pinned checkout.
  - The cache lives in `KIBI_DEPENDENCY_CACHE`, else `$XDG_CACHE_HOME/kibi/dependencies`, else `~/.cache/kibi/dependencies`.
  - `kibi sync --quiet` no longer prints the symbol-coordinate refresh line.

- 0a490cd: The MCP server now checks each Kibi operation's input against the same contract as the CLI JSON route. A field the operation does not define is refused instead of being silently dropped, and a value of the wrong type comes back as the coded `VALIDATION_FAILED` error envelope instead of a bare protocol message. Clients that sent extra fields must drop them. kibi-runtime exports `prepareOperationInput` for adapters.
- 2b7ede7: A requirement whose behavior no longer exists can now say so: set `status: retired` with a `retired_reason`. Until now `closed` meant both "done and still valid" and "retired", so a retired requirement without a successor kept being served as governing by search, hooks and every current-intent check. A retired requirement stops governing, and `kibi check` makes sure nothing current is left hanging off it. This is KB schema 14: run `kibi migrate --yes`, then review the requirements it suggests retiring.
  - New requirement status `retired`, with the required field `retired_reason`. `kb_upsert` refuses `status: retired` without a reason. A retired requirement is out of proof scope ("requirement is retired"), listed under `notGoverning` by `kb_search`, and treated as retired by `symbol-owner-superseded` and the context check.
  - New blocking check rule `retired-reason-missing`: a retired requirement must state why.
  - New blocking check rule `retired-owner-only`: a current fact, scenario or test whose every owning requirement is retired must be relinked to the current owner, archived (`status: deprecated` for facts and scenarios) or deleted (tests).
  - `kibi migrate` (KB schema 14) lists every `closed` requirement that nothing supersedes and whose own source says it was retired (its proof exemption, title, body or a `historical-status:` tag) as a `req_retired_status_suggest` review action. Approving one by id sets `status: retired` and a `retired_reason` quoting those words. Kibi never retires a requirement on its own.
  - `kibi migrate` now suggests `retired` instead of `closed` for requirements with the legacy statuses `deprecated` and `rejected`, and `kb_upsert` lists `retired` instead of `deprecated` as a requirement status.
  - The `kibi-usage` skill explains when to retire a requirement instead of closing it.

### Patch Changes

- 51a228e: kibi-mcp starts again when kibi-cli is not installed next to it. The server read its telemetry signals from `kibi-cli/telemetry-details`, but kibi-cli is only a development dependency of kibi-mcp, so a project or global install of kibi-mcp alone failed at startup with `ERR_MODULE_NOT_FOUND: Cannot find package 'kibi-cli'` (and with `ERR_PACKAGE_PATH_NOT_EXPORTED` beside an older kibi-cli). kibi-runtime now exports `operationTelemetrySignals`, and kibi-mcp reads it from there, from the same bundle that raises the operation's errors, so MCP telemetry also recognizes a rejected write by its class.

  Packing a package now fails when its published files import another package by name that is not in its `dependencies`, `peerDependencies` or `optionalDependencies`, and the release contract installs kibi-mcp without kibi-cli and checks that it answers `initialize`.

- 644b209: A proof receipt recorded before a proof integration's command, artifact, targets, options or producer changed is now reported as `stale_proof_receipt`, as the proving guide already described, and `kibi prove`, `kibi coverage`, `kb_coverage` and `kibi proof explain` name which fingerprint components changed (`fingerprintDrift`). After upgrading, run `kibi prove --stale` if coverage reports a stale receipt for a test whose integration changed since its last proof. Behaviour change: such receipts no longer count as current evidence.

  Coverage hands the engine each test's current execution fingerprint components under a reserved key of the per-contract bindings, so a Kibi CLI and engine of different versions keep working: an engine without the key ignores it and a CLI without it skips the check. `kibi prove` also appends the drifted component names to the fingerprint-mismatch error. Usage diagnostics list `fingerprintDrift` in coverage receipt gap details.

- df02251: When the Kibi engine cannot start, anonymous telemetry now says why in a fixed word, so start failures can be told apart without sending any message text. Every `kibi sync` refusal now has its own error code, so a refusal you can act on (unresolved Git conflicts, a requirement that failed proposition-complete ingestion) is counted as a rejection and not as a Kibi failure.
  - The engine daemon writes its start diagnostic as one JSON line: a fixed failure kind (the error's own code such as `swipl_not_found`, or `already_listening`, `store_locked`, `journal_unreadable`, `prolog_module_load_failed`, `branch_attach_failed`, `invalid_branch`, `daemon_error`) and the message. The client still accepts a plain-text diagnostic and raises `ENGINE_START_FAILED` with the same message as before, plus a `startFailure` property. A daemon that exits without a diagnostic reports `daemon_exited`, and an unreadable diagnostic reports `diagnostic_unreadable`. Telemetry sends this kind as `rejection_code`.
  - `SyncError`s that had no code now have one: `GIT_CONFLICTS_UNRESOLVED`, `INVENTORY_INGESTION_FAILED`, `LEGACY_BRANCH_STORAGE`, `BRANCH_RESOLUTION_FAILED`, `ENGINE_SOCKET_UNREACHABLE`, `KB_SAVE_FAILED`, `STAGING_ATTACH_FAILED`, `STAGING_SAVE_FAILED`, `RELATIONSHIP_SHARD_CLEAR_FAILED`, `SYNC_CHECKPOINT_FAILED`, `SYNC_CACHE_KEY_INVALID`, `SNAPSHOT_COMPILE_REFUSED`, `RECOVERY_TARGET_MISSING` and `RECOVERY_BACKUP_EXISTS`. `git_conflicts_unresolved` and `inventory_ingestion_failed` count as rejections.
  - The MCP error classifier recognizes a missing SWI-Prolog (`swipl_not_found`), a failed engine start (`engine_start_failed`) and an engine that never accepted connections (`engine_connect_timeout`) instead of reporting them as `handler_error`.

- 6411b83: Telemetry now names the error underneath a plain wrapper such as "Upsert execution failed: …": the event carries the wrapped error's code, class and crash frame instead of a generic `operation_failed` from the wrapper. The engine client also stops waiting when the daemon it started exits without listening (reporting `ENGINE_START_FAILED` with the exit code or signal after a one-second grace, instead of waiting out the two-minute start timeout), and a start that does time out reports `ENGINE_CONNECT_TIMEOUT` instead of an uncategorized error.

  On native Windows, Kibi now finds a system SWI-Prolog on the search path: it looks for `swipl.exe` and reads the `Path` variable whatever its case. Before, it looked only for an extensionless `swipl` under `PATH`, so doctor and every Prolog-backed command reported that no SWI-Prolog was installed.

  The engine daemon now starts on Windows named pipes: it no longer tries to create the pipe namespace as a directory, and its start diagnostic and publication lock are written to the runtime directory instead of beside the pipe, where no file can exist.

  Escape backslashes in the file paths Kibi passes to SWI-Prolog, so loading the core modules and attaching a KB work on Windows paths such as `C:\Users\...`.

  SWI-Prolog's standard output and error now use LF line ends on every platform, so queries complete on Windows, where SWI-Prolog otherwise writes CRLF.

  The engine flushes its journal through writable file handles on Windows, where fsync on a read-only handle fails with EPERM.

- Updated dependencies [3e0e613]
- Updated dependencies [0087d57]
- Updated dependencies [d65ab84]
- Updated dependencies [30d56b9]
- Updated dependencies [8263dea]
- Updated dependencies [3c6809e]
- Updated dependencies [0a490cd]
- Updated dependencies [51a228e]
- Updated dependencies [3d41cbb]
- Updated dependencies [644b209]
- Updated dependencies [c6d1600]
- Updated dependencies [2b7ede7]
- Updated dependencies [df02251]
- Updated dependencies [6411b83]
  - kibi-agent-core@0.13.0
  - kibi-core@0.32.0
  - kibi-runtime@2.31.0

## 3.26.0

### Minor Changes

- 43cf20f: Every relationship write now checks the strict-lane pairing of its target fact. A `constrains` link must point at a `subject`, `observation` or `meta` fact, and a `requires_property` link at a `property_value`, `observation` or `meta` fact; a fact without a `fact_kind` is still accepted for either. Before, the KB layer had the check but never ran it, so only the CLI and MCP upsert pre-checks refused the two obvious mismatches (`constrains` to a `property_value` fact, `requires_property` to a `subject` fact), and `kibi sync` or any other direct write stored any pairing. Now `kb_assert_relationship/4`, upserts, batch upserts, upsert dry runs and `kibi sync` all refuse a mismatched link with a `validation_error` naming the target and the fact kinds it needs, which also covers targets such as `predicate`, `rule` or `predicate_schema` facts. Links already stored are left as they are and still read back; `kibi sync` reports a refused link as a failed relationship of its source file.
- dd11641: A fresh clone of a Kibi repository now uses Kibi without anyone running `kibi init` in it. Before, a clone had the knowledge but no git hooks, an empty branch store (so queries answered nothing) and, without a per-user plugin, nothing telling an agent the knowledge base existed, so agents in new clones and cloud sessions ignored it. Now `kibi init` writes a Kibi section into `AGENTS.md` (imported from `CLAUDE.md`), adds a `package.json` `prepare` step that installs the hooks on every dependency install, and the first query, check or write in a clone compiles the branch store itself. Re-run `kibi init` in an existing repository to get the `AGENTS.md` section and the `prepare` step; `kibi doctor` reports them as missing until then.
  - New setup choices `autoSync`, `prepareHooks`, `agentInstructions` (on by default) and `ciGate` (off), recorded on the first `kibi init` in `package.json` `kibi.setup`, or `.kb/setup.json` without a root `package.json`. `kibi init` takes `--[no-]auto-sync`, `--[no-]prepare-hooks`, `--[no-]agent-instructions` and `--[no-]ci-gate`, and the `kibi-bootstrap` skill (3.20.0) asks about them once.
  - Auto-sync: CLI routes, `kibi check` and MCP tools that find this branch's store never compiled compile it first, with a compile that writes nothing Git tracks (no symbol-manifest layout rewrite, no adoption receipt), progress on stderr only, and a fallback to the previous `branch_store_not_compiled` answer when it fails. `kb_status` stays read-only and `kb_apply_plan` never pre-empts a plan. `KIBI_AUTO_SYNC=0` turns it off for one environment.
  - New `kibi hooks install [--quiet]`. The `prepare` step is a Node one-liner that does nothing when `kibi-cli` is not installed (for example `npm ci --omit=dev`), in CI or outside a Git work tree, works under Windows `cmd.exe`, and is not added when a hook manager owns the hooks or there is no root `package.json`. `kibi-cli` exports `./bin/kibi` for it.
  - `AGENTS.md` and `CLAUDE.md` get a marker-delimited section; text outside it is never changed, a link between the two files is written once, and a symlink that leaves the repository is not written through.
  - `kibi init --ci-gate` adds `.github/workflows/kibi-check.yml`, which runs `kibi check` on pull requests (template in `docs/examples/github/kibi-check.yml`).
  - `kibi doctor` has a "Fresh-clone setup" check against the recorded choices, and its missing-hooks remediation is now `kibi hooks install`.
  - The Claude Code, Codex, Cursor, ZCode and OpenCode plugins tell the agent at session start when Kibi's hooks are not installed in the checkout (not where a hook manager or `core.hooksPath` owns them). The check lives in `kibi-agent-core/checkout-hooks`.

- 2924762: Every Kibi release now has one release version, such as `2026.11.0`, that names its exact package set. `kibi --version` prints it next to the CLI version (`Kibi 2026.11.0 (kibi-cli 2.41.0)`), the MCP server title names it, and `kibi doctor` gains a "Kibi release" check that warns when installed Kibi packages come from different releases. The release also declares its compatibility versions (KB schema, operation result protocol, plugin API), so compatibility questions no longer depend on individual package versions.
  - kibi-core ships `release.json`: the release version (`YYYY.M.N`, counting releases within a month), every publishable package's version, and the compatibility versions. `releases/history.json` keeps every release.
  - `bun run version-packages` assigns the next release version, patch-bumps kibi-core when no pending changeset does (so the manifest always ships), and rewrites the manifest and history. `bun run release:check` (CI and the publish workflow) fails when a package version drifts from the manifest.
  - The publish workflow creates a `kibi@<release>` GitHub release that lists the package set, with `release.json` attached.
  - `kibi doctor --format json` carries the manifest under `runtime.release`. A local pack stamped `<version>-dev.<suffix>` counts as its base version.
  - Relationship shards are now read in file-name order on every filesystem, so readers and removal plans no longer depend on directory listing order.

- 029f99b: Telemetry now shows where agents struggle, using fixed signals only. A refused payload names the rule it broke (a JSON Schema keyword or a Kibi check such as `inventory_missing`) and the Kibi schema field (an unknown field name is sent as `other`); an upsert reports whether it was a dry run, a bucketed relationship count and its attempt on the same entity; a search reports a bucketed result count, whether it abstained or showed hints, and whether it repeated a search from the last two minutes; events say whether a Kibi skill was loaded in the workspace in the last 30 minutes, which every host's hooks now detect; and a Kibi fault carries its top stack frame inside Kibi's own packages with a fingerprint, never a path, line or message. Retries, repeated searches and skill loads are matched from one-way hashes kept next to the local queue. A kb_validate_upsert or dry-run refusal also returns `rejection` with its code and issues. The Claude Code plugin's PreToolUse hook now also runs for the Skill tool.
- 03d2308: Telemetry now tells refusals apart from faults. An operation that Kibi refused on purpose (an invalid upsert payload, check findings, a semantic contradiction, a firm decision, a missing entity) is sent with status `rejected` and its fixed error code, and `error` is kept for Kibi's own failures, which also carry the JavaScript class name of the thrown error but never its message. The CLI now keeps the code of mutation refusals instead of reporting them as `operation_failed`. Every event carries `telemetry_version: 2`.

### Patch Changes

- ca3f20f: Usage telemetry and diagnostics now name a `kb_model` or `kb_skills` call by its own tool when its `mode` or `action` is not a known one, including names such as `constructor` that were wrongly resolved through object properties. Internal MCP adapters were otherwise simplified with no change in behaviour, and their tests now pin exact outputs.
- Updated dependencies [ad02757]
- Updated dependencies [9684b7c]
- Updated dependencies [b12a8cf]
- Updated dependencies [64a1563]
- Updated dependencies [5d33486]
- Updated dependencies [43cf20f]
- Updated dependencies [dd11641]
- Updated dependencies [2924762]
- Updated dependencies [015376e]
- Updated dependencies [e3328ea]
- Updated dependencies [0d20a9a]
- Updated dependencies [e3328ea]
- Updated dependencies [44f2265]
- Updated dependencies [529a3f1]
- Updated dependencies [50e0d5c]
- Updated dependencies [529a3f1]
- Updated dependencies [5de5af7]
- Updated dependencies [653a8d7]
- Updated dependencies [3ce342f]
- Updated dependencies [d1207be]
- Updated dependencies [4d7c099]
- Updated dependencies [029f99b]
- Updated dependencies [03d2308]
  - kibi-agent-core@0.12.0
  - kibi-core@0.31.0
  - kibi-runtime@2.30.0

## 3.25.0

### Minor Changes

- 1ab386d: Kibi now leaves generated code to its generator. `kibi doctor`, `kibi init` and `kb_plan_bootstrap` no longer ask for grammar packs because of files a tool generated, and the commit gate no longer asks for requirement links on regenerated code. A repository whose `tree-sitter init`, protobuf or bindgen output adds Rust, C++ or Python files no longer needs those packs, unless its KB actually points at one of those files. A project can also turn down a single pack with the new `kibi.declinedLanguagePacks` list in `package.json`, and the doctor line now says which languages a pack is wanted for.
  - Files marked `linguist-generated` or `linguist-vendored` in `.gitattributes`, or opening with a generator marker (`@generated`, `Code generated ... DO NOT EDIT`, `auto-generated`), count toward a pack only when a tracked KB file names them (a symbol's `sourceFile`, a proof contract's `files`). The doctor line counts the skipped files and marks a language kept only for the KB as "generated, used by the KB".
  - `kibi.declinedLanguagePacks` (validated by `kibi-plugin-sdk` as `kibi-lang-*` names) stops every pack suggestion for that language. Sync and the staged check treat its files as files no plugin reads: coordinates by text match, and a whole-file review instead of the missing-pack block. A generated file whose pack is missing gets the same review. The staged check takes the declined list from the committed configuration, so a pack declined in the same commit as a source change in its language counts from the next commit.
  - `kibi check --staged` no longer asks for requirement links on symbols of generated TypeScript or JavaScript files, and no longer warns `staged_file_ownership_missing` for generated files. A file counts as generated when the commit's base marks it: a `package.json` `kibi.generatedPaths` glob (new; `!` patterns mark a path hand-written), `linguist-generated`/`linguist-vendored` in `.gitattributes` (read from the base tree, `linguist-generated=false` respected), or a generator header in the committed version. A generated file that `.kb/symbols.yaml` names, and symbols that already carry a requirement link, stay fully checked. The output lists the exempted files.
  - When source proofs are suggested next to symbol-only languages, the line names which languages are for proofs and which for symbols only, and every pack named has its files listed.
  - The `kibi-bootstrap` skill (3.19.0) asks about each offered grammar pack and records unwanted ones in `kibi.declinedLanguagePacks`.

- 8a7f08d: Source proofs read PHP, C, Bash and Terraform/HCL files through `kibi-plugin-treesitter`, each exact or refused with its place.
  - **PHP**: imports, calls, environment reads, first arguments, thrown errors and property values (array keys, named arguments, property and constant defaults). Class names resolve through the namespace and `use` imports and are written with backslashes (`App\Mail\Mailer::send`); function names are lower case. An unqualified call inside a namespace is kept only after no project file that opens PHP code (`vendor` included) declares that function in the namespace. `getenv`, `$_ENV`/`$_SERVER` subscripts, `env()`, `Env::get` and `filter_input(INPUT_ENV, ...)` are environment reads; dynamic calls and classes, `eval`, `$$name`, `$GLOBALS`, Reflection and stream-wrapper includes refuse. Numbers are compared by value, `define()`, enum values and array writes are property values (a promoted constructor parameter refuses); in a merge the last literal wins, and duplicate keys, later unread operands, writes through references, `unset`, key-rebuilding functions and property hooks refuse.
  - **C** (`.c` and `.h`): imports, calls, environment reads, first arguments and designated initializer values. Macros the file defines are expanded (a function-like one only where `(` follows); conditional macros, `#`/`##`, symbol-renaming pragmas, trigraphs and `#if` blocks that add members refuse, and an `#include` refuses until Kibi finds that the header defines none of the macros the file uses, other than plain upper-case constant-like ones, no function pointer it calls and no `asm` or symbol alias. Calls through function pointers, `environ`, getter-like unknown functions, a three-parameter `main` and inline `asm` refuse. `property` reads initializers only.
  - **Bash** (`.sh`, `.bash`): imports (`source`, with the script-folder idioms resolved), calls, environment reads and first arguments. A variable the script expands but never sets is an environment read, and one it sets only on some paths refuses. `~`, `test -v` and array-index arithmetic read the environment too. Commands behind `sudo`, `env`, `timeout` and similar wrappers are read; the first arguments `xargs` and `find -exec {}` supply, runners Kibi cannot name, `eval`, `sh -c`, `trap` code, `/proc/*/environ`, alias and prompt code and commands held in variables refuse. A `$0`-relative `source` refuses while another project script sources the file.
  - **Terraform/HCL** (`.tf`, `.hcl`): literal values of an attribute or object key (`extract: property`). Strings keep their blanks and numbers are exact decimals. Values that need evaluation, computed and duplicate keys, `merge` with an unread later argument and `jsondecode`-like functions refuse, and so do a Terragrunt `include` block, any `override.tf`, `*_override.tf` or `.tofu` file in the folder, and a folder Kibi cannot list.

  Values evaluation may drop or convert are refused rather than read: HCL conditional branches, selected collections, `coalesce` arguments and typed variable defaults; PHP slots passed to functions that may take them by reference; C initializers in macros, unions and struct-field calls; Bash commands named at run time and arithmetic on values that are not certainly numbers.

  `kibi init` and `kibi doctor` now suggest the plugin and the matching pack for source proofs in these languages too, and member matching splits PHP names at `\`; for PHP, `excludes` also refuses a member that differs from an excluded item only in letter case. kibi-usage 2.42.0 describes the new languages.

### Patch Changes

- 4187218: Rust source proofs read `#[cfg(...)]`-gated code instead of refusing the whole file. Every gated item is read as if its build compiled it, so an `excludes` or `subset_of` claim holds in every build:
  - A name that gated items bind in several ways (`#[cfg(unix)] use std::process as p;` next to `#[cfg(not(unix))] use mycrate::process as p;`) resolves to each binding, and a getter or macro that is standard in only one branch still refuses.
  - A gated binding may be left out of a build, so the binding of an outer scope (or another crate) is read too.
  - A `cfg_attr` counts as the attributes it applies: `cfg_attr(feature = "serde", derive(Debug))` reads as usual, `cfg_attr(x, tokio::main)` refuses `calls`, and one Kibi cannot split refuses every extract.
  - `#[cfg(test)]` items, and the bindings they make, are still skipped, also with a doc comment between the attribute and the item.

  Files such as tree-sitter's generated `bindings/rust/lib.rs`, whose query constants are `#[cfg(with_*_query)]`, can now be read. The kibi-usage skill (2.41.1) and the proof docs describe the new reading.

- Updated dependencies [f718e79]
- Updated dependencies [1ab386d]
- Updated dependencies [8e6f606]
- Updated dependencies [4187218]
- Updated dependencies [8a7f08d]
  - kibi-agent-core@0.11.2
  - kibi-runtime@2.29.0
  - kibi-core@0.30.0

## 3.24.0

### Minor Changes

- 4b4e7cb: A SWI-Prolog project can now prove its requirements against its own predicates. Exhaustive domains, `value_source` numbers, rule tables, state machines and patterns read `.pl` and `.plt` files with the SWI-Prolog Kibi already runs on, the same way they read TypeScript, JavaScript and Python exports, so a Prolog library no longer has to fall back to file patterns or a harness written in another language to reach `proved`. The kibi-usage skill (2.38.0) ships a `kibi_certificate` module (`resources/prolog-proofs.md`) that Prolog proof files use to write their certificates.

  In a proof contract, `export` names a predicate indicator (`status/1`, `phrase//1`, `operators:operator/2`) and the new `arg` key on `domain_source` and `value_source` names the 1-based argument that holds the members of a predicate with more than one argument. A module file loads as its module and a plain file into `user`. Kibi refuses a read it cannot decide exactly: solutions that leave the argument unbound, more than 100,000 solutions, several arguments without `arg`, `arg` together with `field`, and `arg` on a TypeScript or Python export. A Prolog proof file imports its domain when it names the predicate and loads the file (`use_module`, `library(X)` for a pack's `prolog/` directory, `consult`, `ensure_loaded` or a `:- [...]` list), or when it is the `.plt` beside it. A rule predicate is called once per row and decided by success; a transition table is a predicate of arity 2 or 3 whose solutions are the edges, or a `next/3` predicate driven over its `domains`; a pattern is a single atom or string. One certificate reads one language, and a contract mixing languages is refused.

  Code proof evaluation now goes through one evaluator per language, and a file in a language without an evaluator is refused with the language named. A code proof receipt is now also bound to the files of the symbols its contract reads (`domain_source`, `value_source`, `initial_source`, `pattern_source`, `domains`, `predicate_source`), so it goes stale when the file a domain is read from changes even when that symbol is not `covered_by` the test.

  ## Migration

  No files change shape. Code proof receipts whose contracts read a symbol outside the test's covered symbols get a new binding hash and need `kibi prove` once.

- 79c86a7: Source proofs now read SWI-Prolog. The `references` reader accepts `.pl` and `.plt` files, so a Prolog pack can prove which libraries its modules load, which predicates they call (for example that nothing calls `use_foreign_library/1`), which environment variables they read and which errors they throw. A new `prolog` reader lists one argument of every fact with a given functor, such as the `requires/1` facts of `pack.pl`. Both read the files term by term with SWI-Prolog and never run the project's code. The kibi-usage skill (2.39.0) describes both readers.

  `imports` lists each loaded file as written (`library(lists)`, `helpers`) from load directives and from load goals in clause bodies. `calls` lists `Name/Arity` (or `Module:Name/Arity`) of every goal in clause bodies and directives. It walks control constructs, grammar rules, lambdas and meta-predicate arguments, using the file's own `meta_predicate` declarations and SWI-Prolog's. `env` reads `getenv/2`, `string_args` reads the first argument of calls to `callee`, and `thrown` reads the error of `throw(error(type_error(...), _))` and the `library(error)` helpers. A rethrow of a caught ball does not count as a new error. Operators come from the file's own `op/3` directives, the module export lists it can read, and the SWI-Prolog libraries it loads.

  Some reads cannot be decided statically, and Kibi refuses them with their file and line: a variable called as a goal or closure, a goal qualified by a variable module, a clause asserted from a variable, and conditional compilation. `property` is refused for Prolog files. The `prolog` reader takes `file`, `functor` (`Name/Arity`) and `arg`. It refuses a fact with several arguments when no `arg` is given, and a fact whose argument holds a variable. A list argument contributes its items. The read keeps its members in file order for `precedes` claims.

  ## Migration

  No files change shape. The source reader vocabulary now includes `prolog`.

- f53950a: Source proofs now read Go, Java, C# and Rust. The `references` reader hands these files to `kibi-plugin-treesitter`, which lists what they import, call, read from the environment, pass as a first argument, throw and set as a property value, from their syntax trees and without compiling or running them. The kibi-usage skill (2.40.0) describes it.

  A new plugin capability, `kibi.reference-extractor.v1` (kibi-plugin-sdk), lets a plugin answer the `references` reader for a language Kibi does not parse itself. A provider returns the members it reads exactly and an `unresolved` row (line and text) for each construct it cannot read statically, and Kibi refuses the read with those places. `validateReferenceExtractionResult` checks results. The capability activates only in `augment` mode.

  `kibi-plugin-treesitter` provides it for Go, Java, C# and Rust, in the same bounded workers as symbol extraction. Members are written as the code names them: Go import paths, Java imports (`java.util.*`), C# `using` targets and Rust `use` paths expanded from their groups for `imports`; `os.Getenv`, `System.out.println` (and the method reference `System.out::println`), `Console.WriteLine` and `std::env::var` for `calls`, with `*.name` for a method on an expression Kibi cannot name; `os.Getenv`, `os.LookupEnv`, `System.getenv`, `Environment.GetEnvironmentVariable`, `env::var`, `env::var_os`, `env!` and `option_env!` for `env`; Go panics and Java and C# `throw new X()` for `thrown`; Go keyed literals and C# object, indexer and collection initializers for `property`. Names a file gives itself are followed: Go import aliases, Java single static imports, C# `using static` and `using X = ...` aliases and Rust `use` bindings (`use std::env::var as getvar`) read as the canonical name, and fully qualified forms (`java.lang.System.getenv`, `System.Environment.GetEnvironmentVariable`, `std::env::var`) match too: calls on `java.lang` and C# `System` types are listed under both spellings. C# `imports` also holds the project's `global using` lines, `<Using Include>` items and the usings `ImplicitUsings` adds, and `global::` prefixes are dropped. A function or method used as a value (`logf := logrus.Error`, a C# method group, a Rust path passed on) is listed in `calls`. A Go identifier that shadows a package the file does not import, and a Rust path whose root the file does not bind (a local `mod env`), are not taken for that package. A name computed at run time, the whole environment (including `os.ExpandEnv` and `Environment.ExpandEnvironmentVariables`), an environment getter handed on as a value (`g := os.Getenv`, `System::getenv`), a dot, static-wildcard or glob import that could bring a getter or call into scope, a call with no static name (`fs[0]()`, `<T as Tr>::m()`), reflection (also by fully qualified name, `Activator.CreateInstance` and Go `plugin`) and C# `dynamic` anywhere (for `calls` and `env` alike), a C# `#if` block, a Rust `#[cfg(...)]` item other than `#[cfg(test)]` (whose items are skipped), for Rust `calls` and `thrown` any macro invocation, attribute macro or derive outside the standard library, for Rust `env` a macro whose arguments mention a getter, and for `string_args` a macro whose arguments mention the callee fail the read with their place.

  Proofs use a reference extractor only when its installed files match the release-qualified closure Kibi ships, the same check impact review applies, so an unqualified or modified provider is never imported. Without an active provider the read is refused with what to install. `kibi init`, `kibi doctor` and `kb_plan_bootstrap` suggest `kibi-plugin-treesitter` for symbols when sources in any of its languages are tracked, and for proofs when Go, Java, C# or Rust sources are tracked and it is not active for them, with the exact `kibi.plugins` entry to add; a project without a `package.json` creates one that only holds Kibi's plugin list and gitignores `node_modules/`. `kb_plan_bootstrap`'s source glob now also covers `.pyi`, `.cxx`, `.hh`, `.hxx`, `.cs`, `.sh`, `.bash`, `.tf` and `.hcl`.

  `kibi-plugin-treesitter` 3.0 ships no grammars. Each grammar moved, unchanged, into its own data-only package, so a project downloads only the languages it uses and every language is installed the same way: `kibi-lang-python`, `kibi-lang-go`, `kibi-lang-rust`, `kibi-lang-java`, `kibi-lang-csharp`, `kibi-lang-php`, `kibi-lang-c`, `kibi-lang-cpp`, `kibi-lang-bash`, `kibi-lang-ruby`, `kibi-lang-hcl` (Terraform and HCL) and `kibi-lang-prolog` (SWI-Prolog), all at 1.0.0. JavaScript and TypeScript need no pack, since Kibi parses them itself. A pack holds the grammar WebAssembly and its license, with no code or install scripts. The plugin pins each pack's exact version and each grammar file's SHA-256 in `catalog.json` and lists the packs as optional peer dependencies in their major (`^1.0.0`); a worker checks the bytes before loading them. A file whose pack is missing (`TREESITTER_LANGUAGE_PACK_MISSING`) or another version (`TREESITTER_LANGUAGE_PACK_VERSION`) is now `unsupported` with the install line, and a modified grammar file is `failed` (`TREESITTER_LANGUAGE_PACK_MISMATCH`), for symbols and for references; neither is skipped. Packs resolve where Node finds them from the plugin (npm, pnpm and Bun; not Yarn Plug'n'Play). `kibi doctor` and `kibi init` name the packs the tracked sources need, and `kb_plan_bootstrap`'s plugin offer lists them in `alsoInstall`. `kibi doctor` also names an installed pack whose grammar does not match the pinned hash. While a pack is missing or another version, `kibi sync` warns once per file with the install line, and the staged check blocks a change to that file instead of asking for a whole-file review, so a missing install never disarms the gate.

  Symbol signatures that told overloads apart wrongly are fixed: C++ `f(int&&)` no longer reads as `f(int&)`, a C/C++ variadic `...` and parenthesized declarators (`int (*p)`) are kept, C# `ref`, `out` and `in` parameters and `params` methods get their own signature, Java comments inside a parameter list no longer drop it, and a C++ function declarator inside a parameter or template parameter list is not reported as a symbol. Symbols whose locator changes this way need their `symbols.yaml` entry updated once.

  A file the grammar reads only partly (a C `#include`, a Rust macro, a nested HCL block) no longer stops `kibi sync --refresh-symbol-coordinates` for the whole repository: symbols declared outside its uncovered ranges keep their coordinates, the others get none, and one warning per file names the lines and diagnostics. The staged check validates the same symbols and asks for a review only where a change touches an uncovered range. A file the analyzer cannot read as a whole (a syntax error, which the grammars also report for some valid code such as an `#ifdef` inside an `if`, a timeout or a changed grammar) gives only its own symbols no coordinates and is listed as a failed refresh; the rest of the repository still refreshes. Local gaps past the 64-diagnostic cap are summarized as one range instead of a whole-file limit, so large Terraform files keep their symbols. Kibi's own `.kb/` files are never analyzed as project source, so they no longer ask for kibi-lang-prolog, and a `.pl` file alone (often Perl) no longer counts as Prolog for the pack suggestion.

  The `references` readers refuse more constructs they cannot read exactly, so a claim such as "never calls X" or "reads no environment variable" can no longer pass on code that does. Go resolves a local `os` (parameter, block, `range`, type switch) and a non-standard package imported as `os` by scope, refuses cgo, `//go:linkname` and `.Environ()` for `env`, and lists a method on a receiver that visibly comes from package p also as `p.M`. Java follows receivers by declared type, cast and `new`, reads imports with comments, does not take `import other.System` or a `System` class declared in the file for `java.lang.System`, and refuses `getenv`, `exit`, `halt`, `exec`, `load` and `loadLibrary` on a receiver of unknown type. C# files a bare call under a type only when the file declares it or one known `using static` type has it, and refuses other bare calls and getters it cannot place; `@` verbatim identifiers are read without the `@`. Rust resolves paths through `use`, `mod` and `extern crate` in scope (`use Command as C`, `self::`, `extern crate std as s`) and refuses `env`, `imports` and `string_args` on macros outside the standard library and common formatting macros, `include!`, a nested `env!` and attributes configured with `env`. Kibi's Python reader follows import aliases for `env` and `calls`, reads `os.environ.setdefault`, `pop` and `in`, lists `from urllib import request` as `urllib.request` too, and refuses the whole environment handed on or copied, `getattr` on an imported module, `exec`, `eval`, `__import__`, `importlib.import_module`, `sys.modules` and star imports. Kibi's Prolog reader no longer fails on `meta_predicate` declarations, reads `apply/2` and literal `assertz` clauses, refuses `term_expansion` and `goal_expansion` in the files and in project files they load, refuses an `include` of a file outside `files`, and fails instead of silently dropping a loaded file it cannot read.

  A `references` claim is decided only where it holds. Reference members are matched by name segment (`.`, `/`, `::`), so `excludes` fails on a member under an excluded item (`java.sql` excludes `java.sql.Connection`, `github.com/labstack/echo/v4` excludes `.../echo/v4/middleware`), on the prefix of an item ending in `*` (`java.sql.*`, `os.*`), and, with the member, the item and the files named, on a member that may be the item: a wildcard import, a shorter name (`File.delete`) or a call on a receiver Kibi cannot name (`*.delete` may be `java.io.File.delete`). `includes` and `subset_of` count only members that certainly are an item, so `*.m` never satisfies `X.m` and `os` does not allow `os/exec`. A source proof is rejected when a symbol the test covers or that implements the claim's requirement lies in a file the read does not cover, and the refusal for files the reader cannot read no longer advises dropping them from `files`: it says the claim cannot be decided for them. An `eq`, `subset_of` or `excludes` claim read with `string_args` on an environment getter (`os.Getenv`, `env::var_os`, `System.getenv`, `getenv/2`, ...) is refused with a pointer to `extract: env`.

  Failures that looked like success are now reported. `kibi doctor` fails when a plugin `package.json#kibi.plugins` declares is not installed, and when the installed `kibi-plugin-treesitter` is not the release-qualified build this Kibi pins (such as an older build published under the same version), naming the fix. `kibi sync --refresh-symbol-coordinates` refuses, keeping the stored coordinates, instead of dropping them and reporting success. A symbol Kibi cannot place in its existing source file is reported by `kibi check` (advisory `symbol-coordinates-missing`, a warning) and by `kb_upsert`. `kibi prove` counts a test whose certificate or claim binding was rejected as `refused`, not `passed` (a `refused` field in its summary), and says when a derived binding cannot prove the claim because the receipt is not end to end; `kibi proof explain` and signoff list each claim's bindings and rejections whatever the requirement's proof status, and say why a derived claim is not yet proved.

  C and C++ headers are read as the compiler reads them: an include guard (`#ifndef G` / `#define G` ... `#endif`), the `#ifdef __cplusplus` / `extern "C" {` linkage guard and an `#if 0` block are blanked before parsing, keeping every line and column, so guarded headers keep their symbol coordinates and a header edit no longer blocks the commit. Terraform nested blocks (`validation`, `lifecycle`, `dynamic`, `ingress`) belong to the block that holds them and are no longer analysis gaps, and `moved`, `import`, `removed` and `check` blocks are neither symbols nor gaps. Past the 64-diagnostic cap, local gaps are merged into the fewest ranges that fit, closing first the gaps between them that hold no symbol start, so declarations between gap groups keep their coordinates instead of one range covering the rest of the file.

  ## Migration
  - Install the grammar packs for the languages you analyze next to the plugin, for example `npm install --save-dev kibi-plugin-treesitter@3 kibi-lang-python kibi-lang-go`. Python and SWI-Prolog need their packs too (`kibi-lang-python`, `kibi-lang-prolog`); until they are installed, symbol extraction for those files is unsupported, while Kibi's own Python and Prolog source-proof readers keep working. `kibi doctor` prints the exact line for the tracked sources. Until the packs are installed, those files are reported as unsupported instead of analyzed.
  - Re-check `excludes` reference claims written against a parent name or with a trailing `*`: they now fail on members under it, and claims over files with `*.m` calls or short names that may be an excluded item are refused. A proof whose test covers, or whose requirement is implemented by, a symbol outside `files` is rejected until those files are read. Rewrite environment claims read with `string_args` on a getter to `extract: env`. Scripts that read `kibi prove`'s `passed` count now see refused tests under `refused`.
  - To prove references in Go, Java, C# or Rust, also add `"kibi.reference-extractor.v1": { "mode": "augment" }` to the `kibi-plugin-treesitter` entry of `package.json#kibi.plugins`.

### Patch Changes

- Close more false proofs of the references reader. JavaScript and TypeScript names are read through what they are bound to: renamed and namespace imports, `require` bindings, `node:` built-in names, `globalThis.process`, `import { env } from "node:process"`, destructuring from `process`, `.call`/`.apply`/`.bind`, and imported functions used as values. Modules loaded in place (`process.getBuiltinModule`, `createRequire(url)(...)`, `import()`), non-literal specifiers and code built from text (`eval`, `new Function`, `vm`) fail the read instead of being skipped. Python unpickling (`pickle.loads` and similar) fails the read, SWI-Prolog's `must_be/2` is listed as throwing the errors it throws, a symbolic link to a file that `files` matches is read as that file instead of being skipped, and a Go call to a name another file of the package binds to a function value fails the read.

- 048d1c9: Close false proofs found by testing the language packs before release:
  - A references claim whose subject key or claim text names a project file (also with a repository prefix, another letter case, no extension, or spaces) is rejected unless that file is among the files read, so a claim about one file cannot be decided on another.
  - `excludes` now fails on a longer name ending in the excluded item at a segment boundary (`checkNotNull` excludes `Preconditions.checkNotNull`).
  - Rust raw identifiers (`std::r#env::var`) are read as their plain names.
  - C# method groups handed on as values (`Environment.Exit` in a switch arm, `??`, `yield return`, a lambda body, `!`) count as calls, as does a method group on any receiver (`Process.GetCurrentProcess().Kill`); an `Environment` that is not provably `System.Environment` (pattern or `out` variable, type parameter, primary-constructor parameter, alias, a project type) refuses or is read as what it binds.
  - Go: env reads through a helper or variable in another file of the package, or in another package of the project, refuse; a package imported under a well-known name (`logrus`, `exec`) is listed by its import path.
  - Java: a `System` class of the same package in another source root refuses `System` reads.
  - Python: references through a module's private name (`from tempfile import _os`), reflection on a module (`getattr`, `vars`, a module assigned to a name) and ctypes or cffi refuse; `posix.X` and `nt.X` are read as `os.X`.
  - SWI-Prolog: goals in `'~@'` message lines and in grammar bodies passed to `phrase`/`call_dcg` are read; an aliased include resolves only through the `file_search_path` declarations read, never by path suffix, and include refusals name the file to add to `files:` only when it is the exact resolution.
  - The Cursor hook runner is a self-contained bundle, so a copied or GitHub-installed plugin no longer fails with `ERR_MODULE_NOT_FOUND`.
  - Plugins accept kibi-plugin-sdk 0.6 as a peer.

- f9ec786: Usage telemetry events now carry a `channel`: `release` for an installed Kibi package, `source` when Kibi runs from a checkout of its own repository, or the value of `KIBI_TELEMETRY_CHANNEL` when a harness sets one (for example `agent-test`). Development and test runs can then be filtered out of real usage. Nothing else about what is sent changes.
- Updated dependencies [048d1c9]
- Updated dependencies [d958df6]
- Updated dependencies [4b4e7cb]
- Updated dependencies [79c86a7]
- Updated dependencies [f9ec786]
- Updated dependencies [f53950a]
  - kibi-core@0.29.0
  - kibi-runtime@2.28.0
  - kibi-agent-core@0.11.1

## 3.23.0

### Minor Changes

- 73a4f67: A requirement is no longer `tested` while a value class its typed claims predict is refused has no scenario. Kibi now derives edge cases from each `property_value` fact a requirement grounds a claim on: the bound and the class past it, zero, one and many for an integer count, each set member and the value outside the set, each with a predicted outcome and a stable `CASE-` id. A scenario covers a case when it is not a draft, expects the predicted outcome and assumes a value in the case's class. An uncovered rejection case gives the blocking `uncovered_case` proof gap, so a firm requirement falls below its `tested` evidence floor and `kibi check` fails `evidence-floor`; success cases are reported without blocking. The new `cases` proof stage lists every case with its coverage, `kibi coverage --cases` prints them, `kibi proof explain` names the assumption each uncovered case needs, and the repair plan gains a `case_scenarios` phase whose repairs carry upsert-ready draft scenarios (`caseSkeletons`). `kb_semantic_advisor` previews the cases of each strict-property suggestion in `casesPreview`. When the cases are covered another way, the grounding fact can record a `case_waiver` reason; it counts only once `case_waiver_approved_by` names the person who accepted it.

  ## Migration

  No files change shape. Requirements that were `tested` with a numeric bound or a closed set and no scenario past the bound or outside the set now report `uncovered_case`. Run `kibi coverage --cases` or `kibi proof explain <REQ>`, then for each uncovered case add a scenario that `assumes` a fact in the case's class (for `files_per_batch lte 5`, a fact `files_per_batch eq 6`), `expects: rejection`, is linked with `specified_by` and is verified by a passing end-to-end test. The repair plan's `caseSkeletons` give the fact and draft scenario to start from; a draft never counts until it is made active. If the cases are covered another way, set `case_waiver` on the grounding fact and have a person approve it with `case_waiver_approved_by`.

- 9f18c16: A requirement is no longer `tested` while a quantified claim is grounded only on its verdict. A claim that quantifies over a collection (`each`, `every`, `all`) or bounds a cardinality (`exactly`, `at least`, `at most`, `no more than`) must be grounded on what varies: an integer count or bound, a set of members, a rule over a variable, or a state machine. When every fact grounding it is a boolean `property_value` or a ground `predicate`, the requirement gets the blocking `dimension_unrepresented` proof gap, so a firm requirement falls below its `tested` evidence floor and `kibi check` fails `evidence-floor`. The new `dimension` proof stage lists each such claim with its quantifier and the typed groundings that would represent it, `kibi proof explain` prints them, and the repair plan gains a `dimension_grounding` phase. `kb_semantic_advisor` marks the same clauses with a `dimension` field on each proposition. When a quantifier word ranges over nothing ("start without all network access"), the grounding fact can record a `dimension_waiver` reason; it counts only once `dimension_waiver_approved_by` names the person who accepted it.

  ## Migration

  No files change shape. Requirements that were `tested` with a boolean or ground-predicate fact behind an every/each/all or bounded claim now report `dimension_unrepresented`. Follow `kibi proof explain <REQ>` or the repair plan: replace the boolean with a typed fact from the claim's `rewrites` (for example `uninstrumented_files eq 0` or a rule over the files instead of `instruments_all_loaded_files eq true`), retype any failure-side assumption that opposed it so the requirement keeps its failure side, and re-run `kibi check`. If the quantifier word ranges over nothing, set `dimension_waiver` on the grounding fact and have a person approve it with `dimension_waiver_approved_by`.

- 12b468f: A requirement is no longer `tested` when its scenarios only cover the happy path. A current requirement that grounds a claim (a `requires_property`, `requires_predicate` or `requires_rule` fact) now needs at least one linked scenario that expects `rejection` or `error` and assumes a value or situation the requirement forbids. Without one it gets the blocking `happy_path_only` proof gap, so a firm requirement falls below its `tested` evidence floor and `kibi check` fails `evidence-floor`. Claims that a fresh certificate proves at code scope are exempt, because the certificate already decides both sides. A requirement whose claims state only a capability or an output shape, with no input or attempt to refuse, can record a `failure_side_waiver` reason. The waiver counts only once `failure_side_waiver_approved_by` names the person who accepted it.
  - kibi-core adds the `negativePath` proof stage (`negativeScenarios`, `claims`, `certifiedClaims`, `suggestedNegatives` with an opposing fact per open claim, and `waiver`) and the canonical `scenario-outcome-mismatch` check rule, which reports a scenario that expects rejection or error while current requirements permit everything it assumes.
  - kibi-cli and kibi-mcp add the `negative_scenarios` repair-plan phase, and `kibi proof explain` prints the requirement's failure side.

  **Migration.** No files change shape, but requirements that were `tested` through success scenarios alone now report `happy_path_only`. For each one, run `kibi coverage --by req` (or `kb_coverage`) and follow the repair plan: create the fact from `suggestedNegatives` (or one that matches your test), a scenario with `expects: rejection` (or `error`) that `assumes` it, link it from the requirement with `specified_by`, and verify it with an end-to-end test that exercises the refusal. Then re-run `kibi prove` for that test. If a requirement truly has nothing to refuse, set `failure_side_waiver` with the reason and have a person approve it with `failure_side_waiver_approved_by`.

- cd5b519: Kibi now understands SWI-Prolog source. With `kibi-plugin-treesitter` installed, each predicate is one symbol named `name/arity` (`name//arity` for DCG rules), spanning its PlDoc block through its last clause, so a symbol in `.kb/symbols.yaml` can point at a single predicate and staged impact names the predicate whose clauses changed instead of the whole file. Clauses for another module (`lists:append(...)`) are qualified with that module. plunit tests are symbols too: a `begin_tests(Unit)` block is a `Unit` symbol and each `test(Name)` inside it is `Unit:Name`. The grammar is `tree-sitter-swi-prolog` 0.1.0 (MIT), pinned and shipped as WASM like the other grammars.

  `.plt` files are classified as Prolog test source. A `.pl` file without a language hint or shebang is no longer always left ambiguous between Perl and Prolog: Kibi reads its first 64 KiB and picks Prolog when the leading lines look like Prolog (`:-` directives, clauses, DCG rules) and not Perl, or Perl when they look like Perl (`use strict`, `package`, `sub`, `my $x`) and not Prolog. A file that matches both or neither stays ambiguous. Perl remains file-level.

  Bootstrap discovery (`kibi plan-bootstrap`, `kb_plan_bootstrap`) now scans `.pl` and `.plt` files. A `:- module(Name, Exports)` directive becomes source-module evidence that lists the module's exported predicates, and `.plt` files count as plunit test topology.

  `kibi check` no longer fails with "get_dict/3: Type error" when a requirement's `origin.ref` quotes a URL. Origin values containing `/` were cut at their last slash, so such a requirement also lost its `approved_by` and `kind`, which changed its evidence level.

### Patch Changes

- 8d4d1d4: The `kb_search` answer layer keeps more governing requirements now that requirements carry failure-side scenarios. A matched fact that a requirement's scenario assumes, such as the opposing value a rejection scenario tests, is lifted to that requirement instead of being listed as ungoverned. When an answer must shrink to fit 16 KB, each requirement keeps only its first scenario and test before a lower-ranked requirement is dropped.
- ce41f02: Agents now keep a signoff in the pull request it approves. The guidance used to time the signoff as an end-of-work step and said only that an agent must never set `approved_by` itself, so agents often opened the pull request first and then carried the person's answer in a separate follow-up pull request.
  - kibi-usage 2.37.0, kibi-decisions 1.5.0 and kibi-commit-review 1.4.0 (and the signoff-views resource) say to ask for the signoff before opening or merging the pull request, and to record the person's answer (their name in `approved_by` or a `*_waiver_approved_by` field, their words in `origin.ref` or `approval_ref`) on the same branch and pull request. Writing down an answer the person gave is not self-approval. A pull request that only carries a signoff, firmness or waiver approval is ruled out.
  - The stop-hook signoff reminder (Claude Code, Codex, Cursor, ZCode) adds the same rule. So do the `agent-requirement-unapproved` check action, the `dimension_unrepresented` repair hint and the waiver lines of `kibi proof explain`.

- 43d4366: Usage telemetry data is cleaner and more complete. Telemetry is now off when the home directory lies inside the temp directory, as eval, packaging and end-to-end harnesses set it, so each harness run no longer counts as a new install; Kibi's own eval and packed-test sandboxes also set `KIBI_TELEMETRY=0`. Events now name the host agent from `CLAUDECODE`, `CURSOR_AGENT`, `CODEX_SANDBOX`, `GEMINI_CLI`, `OPENCODE`, `AI_AGENT` or the MCP client name, carry a hashed host session id in every host, and say whether they come from a hosted cloud workspace. Failed CLI commands and MCP tool results now carry a fixed error category: the result's error code (for example `upsert_dry_run_invalid`), the failing `kibi doctor` checks, or the `kibi migrate` approval problem. `kibi migrate --apply-safe` now prints the current plan hash when the approved hash is missing or out of date.

  Hooks in Claude Code, Codex, Cursor, ZCode and OpenCode now all send the anonymous `kibi_hook` event (before, only Claude Code did, and only in diagnostic mode for the others), and each hook remembers, as hashes in `telemetry-sessions.json`, which host session last ran in the workspace. CLI and MCP events take the session id from `KIBI_SESSION_ID`, `CLAUDE_CODE_SESSION_ID` or `CODEX_THREAD_ID` when the host exposes one, and otherwise from that workspace marker (at most 30 minutes old), so events from Cursor and OpenCode sessions, which expose no session variable, can be grouped too. Every host's hook also sends the queue when it is due, and right away at the end of a turn.

- Updated dependencies [73a4f67]
- Updated dependencies [9f18c16]
- Updated dependencies [12b468f]
- Updated dependencies [ce41f02]
- Updated dependencies [cd5b519]
- Updated dependencies [43d4366]
  - kibi-core@0.28.0
  - kibi-runtime@2.27.1
  - kibi-agent-core@0.11.0

## 3.22.0

### Minor Changes

- d89c1d2: Kibi now sends anonymous usage statistics, so its maintainers can see which operations people use, how long they take and how they fail, including in cloud and ephemeral environments where the local diagnostic log is lost. Only fixed names, statuses, durations, error categories, versions and platform are sent. Code, paths, queries, KB content and repository names never are. Turn it off with `kibi telemetry disable`, `KIBI_TELEMETRY=0` or `DO_NOT_TRACK=1`. It is also off in CI and test runs.
  - kibi-agent-core adds `usage-telemetry`, a shared queue and batch sender for PostHog, with a random install id, hashed session ids and no person profiles.
  - kibi-mcp records one `kibi_operation` event per tool call, sends the queue every minute and on shutdown, and prints a one-time notice to stderr.
  - kibi-cli records one event per command, adds `kibi telemetry status|enable|disable`, and prints the one-time notice.
  - kibi-claude records one `kibi_hook` event per hook decision and sends the queue from the Stop hook.

### Patch Changes

- 0b82de0: `kibi check` and `kb_check` no longer fail when the check result file can't be used. If the temp folder can't be written, or the engine writes the file somewhere the caller can't read (for example a shared engine started from a sandbox), the engine returns the violations directly, as it did before result files existed.
- 542a592: `kibi check` and the `kb_check` tool no longer fail with "Query exceeded bounded Prolog output capacity (ENOBUFS)" on a knowledge base whose violations JSON is larger than the engine's 8 MB answer limit. The engine writes the violations to a private temporary file and the command reads it from there, so the report is the same at any size.
- f3150b5: `kb_search` can now suggest which requirements a weakly answered question probably means, found by meaning instead of shared words. Install the optional `kibi-plugin-search-hints` and activate `kibi.search-hints.v1` in `replace` mode under `package.json` `kibi.plugins`. When the intent answer abstains or its top score is below 0.44, `queryAnalysis.hints` lists up to ten current requirements (a hit on a scenario, test or fact is shown as its requirement, under `via`) and the text names the first five. Hints never change the ranked results, the answer layer or abstention, and `hints: false` turns them off. On Kibi's own KB, 20 reworded questions found the right requirement 2 times in the top three; with hints it is shown 14 times.
  - New package `kibi-plugin-search-hints` bundles the MIT-licensed potion-base-8M static embedding (about 7.7 MB, int8) with a pure JavaScript tokenizer checked against the upstream one. It needs no network, native code or download, and caches entity vectors in Kibi's runtime directory, rebuilding only entities whose text changed. It is optional and not part of the default install.
  - `kibi-plugin-sdk` adds the `kibi.search-hints.v1` capability and `validateSearchHintsResult`: a provider may name only the entities it was given, at most 20, scored between 0 and 1 in score then id order. `augment` mode is rejected for it.
  - A provider that throws, times out, returns an invalid result or cannot load gives no hints and a diagnostic; the search still answers.
  - `kb_plan_bootstrap` offers `kibi-plugin-search-hints` once the KB holds 50 or more requirement documents. Plugin offers now carry the `mode` to activate them in. The `kibi-usage` and `kibi-bootstrap` skills cover hints and the offer.

  Migration: none required. Without the plugin, `kb_search` answers exactly as before.

- Updated dependencies [d89c1d2]
- Updated dependencies [90a4dc1]
- Updated dependencies [ff9ac45]
- Updated dependencies [0b82de0]
- Updated dependencies [542a592]
- Updated dependencies [d0d5fc8]
- Updated dependencies [df9f2d4]
- Updated dependencies [3dbac25]
- Updated dependencies [a4f7f6b]
- Updated dependencies [e5a84fa]
- Updated dependencies [8aea1b0]
- Updated dependencies [f3150b5]
- Updated dependencies [239eaf4]
  - kibi-agent-core@0.10.0
  - kibi-core@0.27.0
  - kibi-runtime@2.26.0

## 3.21.0

### Minor Changes

- a84493d: Symbol coordinates no longer cause merge conflicts. `.kb/symbol-coordinates.yaml` is now a local cache that every `kibi sync` derives from source; it is gitignored and never committed. Before, each coordinate record carried a hash of its whole source file, so any two branches that edited the same source file conflicted on it, even when they touched different declarations.

  What changes for you:
  - `kibi init` adds `.kb/symbol-coordinates.yaml` to `.gitignore`. Every `kibi sync` refreshes the cache incrementally, re-extracting only symbols whose source or identity changed, and never rewrites `.kb/symbols.yaml`.
  - The staged check judges symbol evidence by the declaration titles in the staged `.kb/symbols.yaml`. When those titles cover every declaration of a staged source file, that is impact evidence for it, so a body-only edit to a modeled symbol now commits with only the `symbol_semantic_review_needed` warning instead of needing a coordinate refresh staged with it. A renamed or added declaration that `.kb/symbols.yaml` does not list still fails, and the message names the uncovered and stale titles.
  - `kibi check-generated --staged` checks only the `.kb/symbols.yaml` layout and rejects a commit that stages the coordinate cache.
  - Schema 13: `kibi migrate` adds the gitignore entry and removes a committed `.kb/symbol-coordinates.yaml` from the Git index while keeping the local file. Commit the result once; until then `check-generated` blocks commits in repositories that still track the file.
  - The reviewed refresh gate for Python decorator coordinates is retired, since there is no committed coordinate refresh left to review.

### Patch Changes

- Updated dependencies [a84493d]
  - kibi-runtime@2.25.0

## 3.20.1

### Patch Changes

- kibi-runtime and kibi-mcp bundle the same Prolog query fix: a query completes only once SWI-Prolog's whole answer frame has been read, so the MCP server's engine no longer stops reading the Prolog child under Bun.
- Updated dependencies
  - kibi-runtime@2.24.1

## 3.20.0

### Minor Changes

- 90e1657: Source proofs no longer prove false claims about module paths, routes and file captures, and they read real projects' schemas, validators and middleware.

  Fixed, where a false claim could be proved:
  - Set fact members that contain a slash (`rxjs/operators`, `node:fs/promises`, `GET /api/users`, `finance/de`) were cut to their last path segment before Kibi compared them, so "the app must never import rxjs/operators" could prove while the app imported it. Members are now compared whole.
  - The environment extractor now reads through `as`, `<T>` and `satisfies` casts, so `(import.meta as X).env.FOO` is read and an environment object (or `import.meta` itself) handed to a variable fails the read instead of hiding later reads.
  - A glob that matches no file, and SQL migrations with no `CREATE TABLE`, now fail the read, so a mistyped pattern cannot decide a `subset_of` or `excludes` fact over an empty set.
  - A `required_fields` or `nullable_fields` fact with `subset_of` or `excludes` is refused with a reason instead of being compared with whatever members the contract selected.

  Readers:
  - The SQL migration replay reads quoted and schema-qualified names (`"public"."messages"`), several actions per `ALTER TABLE`, `ADD PRIMARY KEY` and `DROP CONSTRAINT` of a foreign key, keeps `$$` function bodies whole, and skips actions that change no column, nullability or foreign key (row level security, triggers, ownership, defaults, column types). Supabase migration folders now read.
  - The validator reader reads valibot objects, and any field that is a Standard Schema.
  - `names_from` names middleware that a zero-argument factory export makes (`requireAuthentication()`) after the factory.
  - The `thrown` extractor reads `throw createX()` as `createX`.
  - A glob `capture` with `**` reads `finance/de` instead of `finance/de/`.
  - A source read's dependencies follow tsconfig `extends` and workspace packages linked into `node_modules`, so a change in a sibling package stales the receipt.
  - A claim a source proof derives is bound with the new scope `source`.

  Modeling:
  - "Every X must have Y" becomes a `required_fields` fact only when the sentence names a schema (a table, object, model and similar, or the words field, column or property), so "Every organization must have an owner" stays a behavioural claim.
  - "A member can never become owner" models `member->owner` (the article was read as the state), and the machine may go unnamed.
  - Scoped package names (`@supabase/supabase-js`), "must be exactly A and B" sets and "at least 30 routes under /api/orgs" counts are recognised.
  - `kb_model` in requirement mode accepts the `includes`, `subset_of`, `excludes` and `matches` operators and a list `value` for set facts.

  The kibi-usage skill (2.32.0) and the proof guide describe the reader details, the empty-read rule and the minimum kibi-cli for the certificate builders.

### Patch Changes

- Updated dependencies [90e1657]
  - kibi-core@0.26.1
  - kibi-runtime@2.24.0

## 3.19.0

### Minor Changes

- c118085: Formal proofs now reach the claims real services make about their routes, database schemas, configuration and code. A new `source` certificate proof kind lets Kibi read a project source itself and check a set fact against what it read, so the test only has to run:
  - `json` and `yaml` read keys, values or items at a path; `glob` reads matching files (or what each `*` matched); `openapi` reads operations, unsecured operations, security schemes or responses.
  - `references` reads environment variables, imports, calls, string arguments, thrown errors or property accesses from TypeScript, JavaScript and Python files. A member Kibi cannot read statically, such as a computed environment variable name, fails the read with its location instead of leaving it out.
  - `schema` reads tables, columns, required or nullable columns and foreign keys from Drizzle, Prisma or SQL migrations.
  - `routes` reads a Hono or Express app's routes and the middleware each route runs, including mounted routers.
  - `validator` reads a zod or pydantic schema's fields, required fields or optional fields.

  A receipt for a source proof goes stale when any file the read touched changes.

  Set facts gain the `subset_of` ("must be one of") and `excludes` ("must never use") operators alongside `eq` and `includes`. Field claims (`required_fields`, `nullable_fields`) accept `table.field` members, and a `middleware` fact with `includes` requires every matching route to run the listed middleware.

  State machine proofs decide temporal claims: a `reachable_pairs` fact with `excludes` ("a cancelled invoice can never become paid") and a `required_waypoints` fact ("every path from draft to paid must pass through approved"). Every machine projection accepts the four set operators.

  A `rule` contract can take a domain from a project source, and a predicate with `harness_for: [SYM-...]` proves its claim at the new `harness` scope when the predicate is a test harness that drives real code. `value_source` accepts `{source, measure: count}`.

  The semantic advisor and `kibi model` turn these sentence shapes into the matching facts. `kibi-cli/proof-certificates` adds `sourceCertificate` and `readProjectSource`.

  The kibi-usage skill (2.31.0) explains the new kind and operators. kibi-traceability (2.3.0) lists every certificate kind that reaches proved and the code or harness scope it needs, kibi-freshness (2.3.0) says a changed file a source proof read also leaves its receipt pending re-proof, and kibi-decisions (1.4.0) says a firm rule a certificate kind can check is proved by a certificate test.

### Patch Changes

- Updated dependencies [c118085]
  - kibi-core@0.26.0
  - kibi-runtime@2.23.0

## 3.18.1

### Patch Changes

- 4d55860: Claim-bound proofs are easier to adopt on an existing project.
  - A count claim over a collection reads the collection itself: a `value_source` entry with `measure: count` uses the size of a list, set, map or object export, so "exactly 32 tools" no longer needs a number export added beside the list just for the proof.
  - `kibi migrate`'s claim-binding reviews now list every modeled claim the test reaches through its scenarios, with the binding a certificate of its kind would get (provable, attested only, or why the kind cannot express the fact), instead of an empty list when no claim was provable as modeled.
  - The semantic advisor models "every member of S has P" requirements as a set fact named for P whose value is S, so the property stays in the requirement instead of only in the test.

  Deleting an `implements` relationship now also removes the target from a symbol's legacy `links:` list in `symbols.yaml` (dropping the list when it empties), so the deleted edge no longer comes back on the next `kibi sync --rebuild`.

  The kibi-usage skill (2.28.0) explains count measures and every-member claims.

- 42566ee: Formal proofs now reach claims that are not numbers. Three new certificate proof kinds read their model from the code and decide the claim exactly:
  - `rule`: Kibi calls the code's predicate functions (`predicate_source`) on every combination of the finite domains the code exports (`domains`) and model checks the claim's fact against that table. A `kibi.logic.v1` rule must hold for every assignment of its variables, a predicate fact (including decision predicates such as `permission_rule`) must be decided as it says, and a set fact whose property names a predicate needs it to hold for every member. A failure names the assignment that breaks the rule.
  - `state_machine`: Kibi reads a transition table or a `next(state, event)` function and checks the transitions, states, initial, terminal or reachable states a set fact names, exactly. Rules over a machine can use `transition`, `reachable`, `initial`, `terminal` and `state`.
  - `regex`: Kibi decides whether the code's pattern (a JavaScript `RegExp` or a Python `re.compile`) accepts exactly the strings a fact's pattern describes, with each engine's own semantics for anchors, `.`, `\d` and case folding, and reports the shortest string only one side accepts. Patterns outside the regular subset (backreferences, lookaround, word boundaries and similar) are refused with the reason. A string constant is checked against an exact string fact the same way.

  String facts gain the `matches` operator, and the semantic advisor models "X must match `re`", "X must be `value`" and "X transitions must be one of a -> b, ..." (and terminal, initial or reachable states) as facts these kinds prove. A `typecheck` proof of a set fact with `property_key: required_fields` checks that every member is a required, non-nullable field of the domain type. `kibi-cli/proof-certificates` adds `ruleCertificate`, `stateMachineCertificate`, `regexCertificate` and `failedCalls`.

  The kibi-usage skill (2.29.0) explains the new kinds.

- c99f89b: Fixes for the certificate proof kinds and for running Kibi from inside a repository:
  - `kibi` run from a subdirectory of a Kibi workspace now uses the workspace's knowledge base (the nearest enclosing `.kb/manifest.json`), the way git finds its repository. Before, it compiled a second, empty branch store in the subdirectory, so queries returned nothing and `kibi prove` reported no proof integration. Relative `--input`, `--output`, `--certificates` and `--write-certificates` paths still resolve from where the command was typed. `kibi init` and an explicit `KIBI_WORKSPACE` keep the current directory.
  - A receipt whose certificate re-checks but derives none of the claims it names now records `evidence_level: tested`, the level coverage reports, instead of `proved`. The same holds for the `kibi prove` result rows.
  - Kibi compiles typecheck witnesses with the import resolution of the nearest `tsconfig.json` (`module`, `moduleResolution`, `paths` and similar), while the checking options stay fixed and strict. A project that resolves like a bundler no longer needs `.js` extensions in witness imports.
  - TypeScript is loaded from the package nearest the witness first. TypeScript 7, which ships without the compiler API, is skipped for an older install further up, and named in the rejection when there is none ("add typescript@6 as a dev dependency"), instead of being reported as missing.
  - A rejected `required_fields` claim names each field that breaks it ("deletedAt is optional or nullable", "x is not a field"), also when the test's own witness failed to compile.
  - A rejected arithmetic certificate, including a `measure: count` claim, names a value that satisfies the assumptions and breaks the claim ("count = 5 satisfies them and breaks it").
  - The typecheck exhaustiveness check reads the witness's syntax tree: a `never` type or a `satisfies` map counts, the word "never" in a comment does not. It now applies only to contracts without `proves`; with `proves`, Kibi checks each claim with its own witness.
  - Set facts gain the `includes` operator for "every member of the set has the property" claims, which the semantic advisor now proposes. Two `includes` facts on the same property never contradict, and one contradicts an `eq` set only when it names a member the `eq` set leaves out. Before, "every role in owner and admin can invite" and "every role in owner, admin and member can invite" were refused as a value conflict. The KB consistency certificates model `includes` as containment.

  The kibi-usage skill (2.29.1) describes the `includes` operator and the typecheck changes.

- bcbeebe: Follow-up fixes for the certificate proof kinds:
  - A `rule` certificate now derives an `includes` set fact ("every role in owner and admin can invite"), checking the property on each listed member, so a true every-member claim reaches `proved`. Before, an `includes` fact was never read as a set and every binding to it was only attested. A `typecheck` certificate derives an `includes` fact on `required_fields`; the kinds that compare the whole set (`exhaustive`, a set-equality `typecheck`, `state_machine`) reject one, since they would read "at least these" as "exactly these".
  - An arithmetic certificate whose assumptions contradict each other, such as a code count of 5 against a fact of exactly 4, is rejected with both values ("the assumptions contradict each other (count = 4 and count = 5) ...") instead of "the claim holds vacuously".
  - A typecheck certificate whose own compile failed is rejected with the first error Kibi's compile of the witness reports, or with a note that Kibi's compile accepts it, instead of only "the type checker did not accept the witness". The declaration files the nearest `tsconfig.json` includes (a `reset.d.ts`, for example) are now part of the witness program.
  - A receipt whose only derived claims are intent-scope (derived from the knowledge base's facts, with no value read from the code) records `evidence_level: tested`, the level coverage reports, instead of `proved`.

  The kibi-usage skill (2.29.2) describes these and how to wire a count claim.

- Updated dependencies [4d55860]
- Updated dependencies [42566ee]
- Updated dependencies [4f06fd5]
- Updated dependencies [03197d8]
- Updated dependencies [c99f89b]
- Updated dependencies [bcbeebe]
  - kibi-core@0.25.0
  - kibi-runtime@2.22.0

## 3.18.0

### Minor Changes

- 94dc89d: A certificate now proves the requirement claims it names, and `proved` says which claims a requirement's certificates cover.

  A certificate-kind proof contract (`exhaustive`, `typecheck`, `arithmetic`, `smt`) names the claim keys it proves in the new `proves` field. For each named claim Kibi derives what the certificate has to establish from the claim's grounding fact, so the author never states it:
  - A set fact (the new `value_type: set` with `value_set`) gives a set-equality obligation. An `exhaustive` certificate meets it when its domain, read from the code, is exactly the set and the domain symbol is covered by the test; a `typecheck` certificate meets it when Kibi's own witness, which compares the domain type with the set both ways, compiles.
  - A numeric fact gives a constraint. An `arithmetic` or `smt` certificate meets it when its assumptions are the fact's constraints; a new `value_source` field names the code constants that bound the variable, which `constraint_source` used to require.
  - A fact with no derivation (a behavioral claim) gives an attested binding, which counts as `tested`.

  `kibi prove` records one binding per claim in the receipt's `claim_bindings` (derived, attested or rejected, with the reason) and prints it. Kibi re-judges each binding against the current KB when it reports, so a binding goes stale when its fact changes. A requirement reports `proved` only when every applicable claim has a derived, code-scope binding from a fresh certificate that re-checks.

  The semantic advisor now models closed lists ("must be one of red, green or blue") as set facts. KB consistency certificates support set facts.

  `kibi coverage`, `kibi proof explain` and the HTML report show claim-level evidence (`claimSummary`, `claimEvidence`, "n/m claims proved"), and the `proved` floor gap lists the unproved claims. The new blocking `proof-contract-claims` check reports a certificate contract that names no claims, names a key that is no current claim, or names a claim its kind cannot express. The kibi-usage (2.27.0) and kibi-traceability (2.2.0) skills explain claim binding to agents.

  **Migration (breaking):** KB schema 12. `kibi migrate` pins `proves` on every certificate contract with exactly one claim it could prove and lists the rest for review; until a contract names its claims, `proof-contract-claims` blocks and its certificate proves nothing. A requirement that reported `proved` from a certificate before reports `tested` until its claims are bound and re-proved. The requirement proof payload is now `kibi.requirement-proof.v5`. Facts with a legacy `allowed_values` list are read as sets; nothing is rewritten.

- a71798f: Proof contracts can now earn `proved` evidence with certificate proof kinds that Kibi re-checks itself.

  A proof contract sets `kind` to one of the runner kinds `e2e`, `example` or `property`, which support `tested`, or to a certificate kind, which supports `proved`:
  - `exhaustive` runs a check on every member of a finite domain the code defines. The contract names the domain with `domain_source`; the proof must import that symbol, and Kibi loads the export itself and rejects a certificate that does not cover exactly its members.
  - `typecheck` names a `witness` file that stops compiling when a domain member goes unhandled (an exhaustive switch ending in a `never` check, or a mapped type over the domain). Kibi compiles the witness itself, strict and with the workspace's TypeScript, and checks it is the workspace file and imports the domain.
  - `arithmetic` states a claim about one integer or real variable. Its assumptions must be exactly the constraints of the typed numeric facts the contract names in `constraint_source`, and Kibi decides the claim exactly: the facts must be satisfiable and entail it for every value.
  - `smt` carries an SMT-LIB query that asserts the `constraint_source` facts and the claim's negation. Kibi re-runs z3 or cvc5 on it and accepts only `unsat`.

  `arithmetic` and `smt` prove that the knowledge base's facts entail a claim, not that code follows those facts.

  Tests build certificates with the new `kibi-cli/proof-certificates` helpers and leave them in the directory `kibi prove` names in `KIBI_PROOF_CERTIFICATES`; outside `kibi prove` writing a certificate does nothing. A requirement reports `proved` when it is `tested` and every scenario has a test whose fresh receipt carries a certificate that still re-checks. `kibi coverage`, `kibi proof explain` and the report show the new certificate evidence, the report counts requirements proved by certificate, and a stored certificate that stops re-checking is listed with its reason under `certificateRejections`.

  **Receipts:** `kibi prove` now writes `kibi.proof-receipt.v2`, which adds the contract kind, the evidence level, the certificate, its digest and, when a certificate is rejected, the reason. Existing `kibi.proof-receipt.v1` receipts stay valid and support `tested`. Older Kibi versions do not read v2 receipts, so upgrade every checkout that proves requirements together. The kibi-usage skill (2.26.0) explains certificate kinds to agents.

- 0d68081: Requirements now state the evidence they need, and `kibi check` fails any current requirement whose evidence is below it.

  A requirement can set `required_evidence` to `proved`, `tested`, `asserted` or `unverified`. Without it, a firm requirement needs `tested` evidence and any other requirement needs none. The new canonical `evidence-floor` rule of `kibi check` and `kb_check` reports every current requirement whose evidence level is below its floor, with the level, the floor, where the floor comes from and the proof gaps to fix. Requirements whose only gaps are receipts older than the code count as pending re-proof and pass; `kibi check --fresh-evidence`, meant for CI right after `kibi prove --all`, fails them and also needs a clean proof snapshot.

  The floor replaces snapshot files of every requirement's proof gaps: a pull request that adds a requirement no longer edits a shared baseline, and the floor sits in the requirement a reviewer reads. `kibi proof impact`, which compared coverage with such a baseline, is removed; use `kibi check --rules evidence-floor` and `kibi proof explain <id>`.

  **Migration:** the knowledge-base schema moves to version 11. `kibi migrate` writes `required_evidence: asserted` on every current firm requirement that has no scenario verified by an end-to-end test with a proof contract and a passing receipt, so an upgraded knowledge base passes; raise a floor to `tested` once the requirement has an end-to-end proof. Requirements that keep `tested` are listed, and `kibi check --rules evidence-floor` shows any whose proof still has gaps, such as a stale receipt. For the same reason, requirements `kibi bootstrap` imports from a person's documents are recorded with `required_evidence: asserted`, so a freshly bootstrapped knowledge base passes `kibi check`. A knowledge base below schema 11 is not judged by `evidence-floor` until it is upgraded. The kibi-usage skill (2.25.0) explains floors to agents.

### Patch Changes

- 1fea8f6: Fixes from running the formal-proof lane on two test projects.

  **Migration note:** a type-shape symbol (interface, type alias, enum) covered by a unit test now counts as covered only while that unit test has a current passing receipt; an authored `status: passing` is no longer enough. After upgrading, give those unit tests a `proof_contract` and run `kibi prove --stale`. Until then coverage lists the symbols in `uncoveredSymbols` with `structural_unit_receipt_not_current`.
  - `kibi migrate` pins a `tested` floor only where the proof ladder would accept it (newest receipt, every gap), so a migrated project no longer starts with dozens of `evidence-floor` violations.
  - `kibi check` prints the evidence-floor suggestion in text output without `--fix`, and the suggestion names the failing receipts, uncovered symbols and missing coordinates.
  - `kibi coverage --status` judges receipts with the same per-contract binding as the unfiltered report.
  - Certificate domains: `domain_source.export` names the export when it differs from the symbol title; TypeScript domains load through bun, the workspace's tsx, or node with a resolve hook for extensionless and `.js` imports; imports of compiled output map back to sources through `tsconfig.json`; Python domains (`Enum`, `dict`, list, tuple, set) load with `python3`.
  - An exported constant matched by name is judged as a narrow symbol by the upsert granularity check, as the staged gate and `kibi check` already did.
  - `kibi prove` no longer prints a raw `git show` error for a newly added test document, attributes a valid all-pass test report per test, and stops the producer's whole process group on Ctrl-C.
  - New `kibi prove --stale` reruns only tests without a current passing receipt.
  - New `success_policy: own_results_first_attempt` judges each obligation by its own native-case result when a run failed only in execution, so one unrelated failing Playwright case no longer fails every receipt of the suite. The Playwright reporter now marks global errors (`setup`), global timeouts (`timed_out`) and interruptions as run-level failures, which still refuse every obligation.
  - `kibi prove` prints each integration it starts and ingests on stderr, records ingested integrations in `.kb/proof/runs/prove-progress.json`, and `kibi prove --resume` skips integrations an interrupted run already ingested at the same snapshot.
  - With `--test`, `--requirement` or `--stale`, a direct `playwright test` integration runs only the selected tests' `proof_bindings[].source_file` spec files; every producer receives them as `KIBI_PROOF_SOURCE_FILES`.
  - New `kibi proof run-steps` runs `proof/steps.json` as a `command` integration and writes the per-test report.
  - Receipt binding ignores a test document's `links`, so adding a link no longer stales its receipts; receipts bound the earlier way stay current.
  - The tree-sitter analyzer keeps a file with more than 64 decorated declarations decorator-only (the last diagnostic summarizes the rest), so `kibi sync --refresh-symbol-coordinates` no longer aborts on it.
  - `kibi sync --refresh-symbol-coordinates` counts refreshed symbols against the stored coordinate artifact.
  - New `coarse_anchor_only_review` diagnostic for requirements implemented only by whole-file anchors.
  - `kibi proof inspect` detects `node --test` and `bun test` in root and workspace scripts.
  - `kibi doctor` warns instead of failing when an augment-mode plugin's secret is missing, and the merge-driver setup names the project's package manager.
  - `kibi coverage` text output groups traceability and proof counts.
  - Claim texts that differ only in whitespace or trailing punctuation match.
  - `pack:all -- --dev-version` stamps local packs `<version>-dev.<sha>`.

- 26bfdd6: Close the remaining proof-lane issues.
  - `kibi upsert` keeps the properties an update leaves out in the compiled store, as the authored file already did. A relationship-only upsert no longer drops `required_evidence` (or `priority`, `owner`, `tags` and the rest) from the stored requirement, so `evidence-floor` stops judging it by firmness until a `kibi sync --rebuild`.
  - A Python certificate domain loads with `KIBI_PYTHON`, the active virtualenv, or a `.venv`/`venv` from the domain file's directory up to the workspace root before `python3` on `PATH`, so a domain that imports project dependencies is checked. A failed load quotes the traceback's exception line (`ModuleNotFoundError: ...`) instead of its header.
  - The `kibi coverage` summary carries `linkCoverageScope: "priority_must"`, and the table titles the link counts `Links (priority: must)`, so `evaluated: 0` on a KB without must-priority requirements no longer reads as if nothing was proved.
  - `kibi sync` counts distinct relationships in both summary blocks: an edge stated in front matter and again in a symbol manifest or shard counts once, so the imported count no longer exceeds the KB total.
  - After an applied migration, `remainingPlan` is a `kibi.migration-plan-digest.v2`: it lists the first 20 automatic actions as `{ id, code, state, autoApplicable, dependsOn }` and counts all of them under `automaticSummary` (`total`, `ready`, `blocked`, `omitted`), instead of embedding every automatic action with its full input.

- Updated dependencies [94dc89d]
- Updated dependencies [a71798f]
- Updated dependencies [0d68081]
- Updated dependencies [1fea8f6]
- Updated dependencies [26bfdd6]
- Updated dependencies [b3b3cbd]
- Updated dependencies [e421be0]
  - kibi-core@0.24.0
  - kibi-runtime@2.21.0

## 3.17.0

### Minor Changes

- 39721a1: Every requirement now reports how strong the evidence behind it is, and passing end-to-end tests are no longer called proof.
  - `kb_coverage` / `kibi coverage` rows carry `evidenceLevel`: `proved` (a re-checkable certificate covers every case; no proof kind issues one yet, so nothing reaches it today), `tested` (fresh end-to-end receipts cover every linked scenario), `asserted` (a person stands behind the requirement: it was approved, or it is firm by `firmness` or a non-agent origin, but nothing current checks it) or `unverified` (an agent wrote it and no person approved it). Each row lists the `evidence[]` entries that earned the level, with `kind`, `scope` and `level`, and the summary counts rows per level under `evidenceLevels`.
  - The HTML report shows each requirement's level next to its id and counts the asserted and unverified requirements; its headline is now "Tested end to end" and the badge reads `% tested`. `kibi signoff` adds the level to each requirement's proof line when it is weaker than tested. The `kibi coverage` table gains an `Evidence` column and prints the per-level counts as `asserted=… proved=… tested=… unverified=…`. `kibi signoff` now counts a top-level `approved_by` as approval, as the evidence level does, so an approved agent requirement no longer shows as awaiting approval.
  - The `kibi-usage` skill (2.23.0) explains the levels and tells agents never to report an asserted or unverified requirement as tested or proven.

  **Migration (breaking).**
  - The requirement proof contract is now `kibi.requirement-proof.v4`. `proofStatus: proven` is renamed `tested`; filter with `--status tested` (`statuses: ["tested"]`), since `proven` is rejected.
  - Coverage summaries rename `proofProven` to `proofTested`. `kibi proof impact` results rename `proofProven` / `currentUnproven` to `proofTested` / `currentUntested`, `kb_apply_plan` closeout `proofState: proven` is now `tested`, and the diagnostic usage field `coverage_proven_count` is `coverage_tested_count`.
  - `proof/baseline.json` files move to `kibi.proof-baseline.v3` with `proofTested`, `currentUntested` and `proofStatus: tested`. `kibi proof impact` still reads a committed v2 baseline, treating its `proven` rows as `tested`, so rewrite the file in the same commit you upgrade in or the next one.
  - No knowledge-base migration is needed: nothing stored in `.kb/` changes.

- a1c7479: `kibi check` and `kb_check` now prove that the knowledge base is consistent, and leave a certificate for each answer that an independent checker re-checks.

  The new canonical `kb-consistency` rule states four theorems about the facts current requirements name and produces a `kibi.certificates.v1` certificate for each: property facts are consistent (a model per subject, property and scope, or an irreducible contradiction core with one model per dropped fact), predicate facts and allow/deny decisions are consistent (one truth value per atom, one decision per key, or the two facts that disagree), and stored rules are stratified (a stratum per rule predicate, or a negation cycle). A separate checker module re-checks every certificate by evaluation only; it never runs the search that found it and does not load `checks.pl`. Each contradiction it re-verifies is a blocking violation that names the core facts and the requirements behind them, with the certificate under `evidence.certificate`; a certificate the checker rejects also blocks.

  The property theorem is joint, so facts that contradict only together (every pair still admits a value) are reported even though the pairwise `domain-contradictions` rule is silent. `kibi check --staged` runs the rule too, so a commit that introduces such a contradiction is blocked. Contexts the checker cannot compare (mixed value types or units, unsupported operators or polarities, cores whose validity windows never overlap) are reported by the new advisory `kb-consistency-unresolved` rule and never count as consistent. Opposing rule pairs and scenario feasibility are not certified yet.

  Certificates are regenerated on each run and are not committed. `kibi check --write-certificates <file>` saves the bundle, and `kibi check --certificates <file>` re-checks a saved one and prints the `kibi.verification.v1` report (a verdict of `proved`, `disproved` or `unresolved` per theorem, and every rejected certificate with the reason). The kibi-usage skill (2.24.0) tells agents how to act on the new findings. The kibi-freshness skill (2.1.0) now checks consistency with `domain-contradictions`, `kb-consistency` and `kb-consistency-unresolved` instead of the pairwise rule alone, reports a `kb-consistency` core as a conflict to resolve by superseding or changing a requirement, and reports an unresolved context as unresolved.

  **Migration (breaking for KBs with joint contradictions).** No knowledge-base change is needed. A knowledge base whose facts contradict only jointly now fails `kibi check` until one of the requirements is changed or superseded; the violation names the core and the requirements to choose from. Integrations that pass a fixed `--rules` list or `rules` input are unaffected until they add `kb-consistency`.

  Evidence levels and `kibi signoff` now count an agent-written requirement as approved only through `origin.approved_by`, the field `agent-requirement-unapproved` already reads. The top-level `approved_by` approves an exception, and an agent can write it, so on its own it no longer raises a requirement to `asserted` or shows it as approved in signoff.

### Patch Changes

- Updated dependencies [39721a1]
- Updated dependencies [a1c7479]
  - kibi-core@0.23.0
  - kibi-runtime@2.20.0

## 3.16.3

### Patch Changes

- 140a61c: `kb_model` with `mode: "predicates"` and an explicit `schemaId` now accepts a project-local schema when the claim names the predicate and every one of its arguments. Before, a schema without keywords or examples scored below the applicability threshold and was refused even though the claim stated it directly. When an explicitly selected schema is still refused, the reasons now list which predicate or argument names the claim leaves out.
- 16ed600: MCP tool descriptions now say when to pick a tool over its neighbours: `kb_status`, `kb_find_gaps`, `kb_coverage` and `kb_graph` point to each other and to `kb_check`, `kb_query` and `kb_search`. `kb_model`, `kb_compile_intent`, `kb_plan_bootstrap` and `kb_prepare_impact_review` now say which job each one is for. Every input of `kb_find_gaps`, `kb_coverage` and `kb_graph` now has a description, including defaults, how filters combine, and when traversal stops. The `scope` input of `kb_prepare_impact_review` now shows its two accepted shapes; before, MCP clients saw it as an untyped value.
- 3162508: `kb_upsert` with `dryRun: true` now refuses every payload the real write would refuse, with the same message. Before, a dry run could report a payload valid that the write then rejected: a relationship whose target entity does not exist, a symbol that mixes `executable_for` with `implements` or `covered_by` (in one payload or against links it already has), or an authored document path or format the write cannot use. Such a refusal now comes back as an invalid dry run, and a refusal that carries an error code (for example `SOURCE_PATH_INVALID`) also returns it as `errorCode`.
- 668c332: `kb_upsert` with `dryRun: true` no longer reports a broken installation as an invalid payload. When a module Kibi needs for validation cannot be loaded, the dry run now fails as a tool error that names the missing module, instead of answering "payload is invalid" with no way to fix the payload.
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
  - kibi-core@0.22.5

## 3.16.2

### Patch Changes

- 5a4f599: An idle connection to the engine daemon no longer keeps its client process alive. `kibi-mcp` now exits once its input closes, also after tool calls that went through the engine such as `kb_model` analyze; before, it stayed running until killed. A failed `kibi sync` now prints its error once; before, the same error block appeared twice.
- 5878542: Successful tool calls in the diagnostic usage log no longer carry the `handler_error handler: Unhandled MCP handler error.` hint; their `tool_call.hint` is now empty.
- 5878542: `kibi` and `kibi-mcp` now exit at startup with a clear error when started on Node.js older than 22, naming the Node version and path they found. Before, npm only warned about the `engines` mismatch and commands failed later with errors such as `Map.groupBy is not a function` in the pre-commit hook.
- Updated dependencies [98b9422]
- Updated dependencies [df68ff3]
- Updated dependencies [7997b6d]
- Updated dependencies [5a4f599]
  - kibi-runtime@2.18.2

## 3.16.1

### Patch Changes

- 88f2303: Routine dependency refreshes: the Kibi CLI picks up a patch release of its YAML parser, the MCP server a newer zod validation library, and the OpenCode plugin a newer OpenCode plugin SDK and TUI toolkit. No behavior change is intended.

  Bumps `yaml` to ^2.9.1 (kibi-cli), `zod` to ^4.6.7 (kibi-mcp), and `@opencode-ai/plugin` to ^1.19.0 with `@opentui/core` and `@opentui/solid` to ^0.6.3 (kibi-opencode); the OpenCode TUI bundle still builds and its tests pass against the new toolkit.

- 25d537e: Symbol coordinate refresh no longer treats `sourceFile` as an unrestricted filesystem path. Absolute paths and `..` escapes are rejected at upsert and refused at read time, so MCP/CLI coordinate refresh cannot probe files outside the workspace.

  Tighten Prolog `sourceFile` typing to `workspace_relpath` in `kibi-core` (and the CLI schema mirror), add `resolveWorkspaceSourceAbsolute` confinement (with realpath checks), and cover the escape oracle with regression tests in CLI and MCP.

- Updated dependencies [25d537e]
- Updated dependencies [63e0e1f]
  - kibi-core@0.22.4
  - kibi-runtime@2.18.1

## 3.16.0

### Minor Changes

- 10c158c: Bootstrap plans now name what to compare for intent claims they cannot model, not only for the claims they plan. A claim left as "Intent claim needs authoring" next to a prose-only current requirement on the same topic gets a `conflict-review:` diagnostic naming that requirement, with an instruction to compare the two when the claim is compiled with `kb_compile_intent` and to report the verdict through `conflictReviews`; the knowledge-source summary and `recommendedActions` count those claims. The pre-commit hook (`kibi check --staged`) now blocks an entity document the commit adds or edits without the body context that full `kibi check` requires (`entity-context-missing`), so a commit can no longer carry an entity `kb_upsert` warned about.

  Migration: commits that add or edit a requirement, scenario, test, ADR or observation fact without body context are now refused by the hook. Entities that already lacked context at the last commit, and entities the schema 8 migration acknowledged in `.kb/manifest.json`, are not blocked, so migration commits and edits to legacy entities keep passing; add a `## Context` section (requirements) or a prose body to new entities.

  A `kb_upsert` refused for a coarse symbol link now returns a coded error (`SYMBOL_GRANULARITY_VIOLATION`) in the MCP error envelope and the CLI JSON route, with the same message; before, only a dry run carried a code. The candidates in that message, and in the hook's `symbol_granularity_violation`, list functions, methods and accessors before properties. `kb_status` `schemaStatus.warning` on a legacy KB without a manifest now says to run `kibi migrate --yes`, matching `bootstrap.nextAction` and `kibi doctor`.

### Patch Changes

- a1765e5: Directories that mirror the official MCP Registry will advertise the project-local start command for kibi-mcp after the next registry publish. Install `kibi-core`, `kibi-cli`, and `kibi-mcp` as dev dependencies in the repository, then start the server that is already installed there. A global `npx -y kibi-mcp` downloads a separate copy and does not attach to that repository's knowledge base.

  The registry manifest sets `runtimeHint` to `npx` and a positional `runtimeArguments` value of `--no-install`, which the server.json schema passes to the runtime rather than to the server binary. The description notes that the package must be installed as a project dev dependency. Version sync still rewrites only the manifest version fields.

- Updated dependencies [10c158c]
  - kibi-runtime@2.18.0

## 3.15.0

### Minor Changes

- 410614e: `kb_check` no longer reports a bare "No violations found" after a change to code that implements requirements. Its rules compare links, coverage and facts, never code with a requirement's prose, so a change that contradicts a requirement used to pass with "0 violations", and agents read that as permission to keep it.

  An impact-enabled `kb_check` (with `sourceFiles`, `includeWorkingTreeDiff` or `staged`) now emits `requirement_statement_unverified` (warning, not blocking) for each current requirement a changed behavioral symbol implements: it names the changed symbols and quotes the requirement's statement with its firmness, and suggests asking the person before keeping a change that contradicts it. The text summary then opens with "No structural violations found" and those requirement ids. A requirement whose own document changed in the same change is left to the firmness and supersede checks; closed, superseded and deprecated requirements are skipped.

- 5552b1f: `kb_compile_intent` no longer reports "no conflict" for intent it could not check. Prolog compares only requirements that have a logical model, so a claim the advisor left as an ontology gap, or one next to a current requirement that exists only as prose, used to come back as `no_conflict` even when discovery had just returned a requirement saying the opposite. The plan now says the check is unresolved, names the related requirements the agent must compare, and blocks when the agent reports a conflict. Bootstrap plans name the same requirements for review before approval.
  - `contradictionAnalysis` gains `reasons` (`unmodeled_target` with the claim keys, `unmodeled_related` with the requirement ids, `analysis_unavailable`), `reviewCandidates` (up to five related current requirements with discovery score at least 0.1: id, title, the sentence sharing the most terms with the intent, statement, score, `modeled`, `review`) and `nextAction`. Any reason makes `outcome` `unresolved`.
  - New `kb_compile_intent` input `conflictReviews: [{requirementId, verdict: "conflict" | "no_conflict", note?}]`. A `conflict` verdict makes the outcome `conflict` and the plan `blocked`; `no_conflict` clears that candidate. A verdict on a current requirement discovery did not rank is honored; one that names no current requirement is ignored with a diagnostic.
  - Pending reviews do not change the plan status: a plan whose propositions are modeled stays `ready` with `Contradiction check incomplete: …` in its diagnostics and becomes `no_conflict` once every candidate is reviewed. An unmodeled target keeps the plan `needs_resolution` as before, and its outcome stays `unresolved` after review.
  - `kb_plan_bootstrap` adds `review_against:<id>` evidence and a `conflict-review:` diagnostic for each planned intent claim that has prose-only current requirements on the same topic.
  - `kibi-usage` 2.20.0 and `kibi-bootstrap` 3.15.0 tell the agent to compare and report instead of reading `unresolved` as consistent.

- 733b5b7: `kb_upsert` now refuses a coarse symbol link when it is written instead of leaving it for the pre-commit hook. A payload that only adds `implements` or `covered_by` to a stored symbol is judged against the stored `sourceFile` and `granularity_reason`, and a class-level symbol whose public methods are behavioral symbols is refused with those methods as candidates, as `kibi check` (`symbol-granularity`) and the staged hook already did. `symbol-coverage` on a symbol that already has `covered_by` now names the missing link: which test does not verify which implemented requirement, and the `verified_by(SCEN-…, TEST-…)` or `verified_by(REQ-…, TEST-…)` that connects them, instead of asking for `covered_by` again.

  Migration: a `kb_upsert` with `dryRun: true` on an invalid payload now returns an error envelope (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `UPSERT_DRY_RUN_INVALID`; `data.valid: false` and `data.errors` are unchanged. Callers that read `status` to decide whether a dry run passed now see the failure; callers that read `data.valid` need no change. Links-only upserts that relied on the gap to attach a class-level symbol are now refused: move the links to the method symbol or set an allowed `granularity_reason`.

  An invalid `status` lists only the values of the entity's type. A requirement whose grounding fact does not exist yet is told to write the fact from the `kb_compile_intent` plan's earlier step first, instead of being told the fact lacks a `claim_key`.

### Patch Changes

- 61c610a: Three fixes for teams moving a legacy knowledge base onto the current Kibi. The first `kb_upsert` after `kibi migrate` no longer adds an unrelated `type:` line to the file it edits: migrate now writes that line itself, so it lands in the migration commit. On a legacy KB, `kb_status` now names `kibi migrate --yes` as the first step, as `kibi doctor` already did, instead of `kibi init`. And the `kibi sync` summary now shows what the KB holds, not only what the sync recompiled.
  - `kibi migrate --yes` adds the folder-implied `type` (for example `type: req` under `.kb/requirements/`) as the last front matter key of every authored entity file without one, at any schema version, and changes no other line. A KB that was already migrated without it gets the same edit from the next `kibi migrate`, planned as the automatic `entity-type-backfill` action. A status-only `kb_upsert` after the migration then changes only the `status` line.
  - With a legacy `.kb/config.json` and no `.kb/manifest.json`, bootstrap activation reports `root_partial` with the reason `kibi doctor` gives, and `kb_status.bootstrap.nextAction` is `{operation: "kibi migrate --yes", required: true}`.
  - The `kibi sync` summary opens with `KB Totals` by type and the KB relationship count, counted from the store after the sync, followed by `Imported This Sync (changed sources only)`. When the store cannot be counted, the summary falls back to the previous `Entity Counts` block.

- f4c5822: After a migration, the `kb_apply_plan` digest of the remaining plan now says when an automatic action in it is blocked: it waits for the actions in its `dependsOn` and needs no approval until a later plan shows it ready. Before, a blocked automatic action looked like something left to approve. The Claude hook's firm-edit question no longer prints a double full stop after a requirement title that ends in one.

  The digest's `next` text appends a count of blocked automatic actions when there are any. `firmEditConfirmation` in `kibi-agent-core/decision-guard` trims a trailing full stop from the named requirements before closing the sentence.

- 425df3d: Two `kb_upsert` refusals that cost agents extra round trips are gone. Updating a test that already carries proof receipts no longer fails with "proof_receipts are append-only" when the update simply leaves the receipts out; the stored history is kept. A requirement upsert that lacks its semantic inventory now gets the ready contract in the error, so one resend succeeds without a separate `kb_model` call.
  - `validateAppendOnlyProofReceipts` returns the stored `proof_receipts` (and the receipt-bound `verification_scope` and `verification_perspective` the payload omits) when an update has no `proof_receipts`; the upsert validates and writes with that history. Sending a changed or shortened history is still refused.
  - The `Proposition-complete ingestion failed` error now ends with the JSON contract `kb_model` mode `analyze` returns for the prose (`semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash`, `semantic_inventory`, `logic_claims`), keeping statuses the payload already set for the same `claim_key`.

- Updated dependencies [5552b1f]
- Updated dependencies [61c610a]
- Updated dependencies [f4c5822]
- Updated dependencies [733b5b7]
  - kibi-runtime@2.17.0
  - kibi-core@0.22.3

## 3.14.3

### Patch Changes

- 2057e51: A requirement without a proposition inventory that once failed to compile no longer gets stuck. Before, after `kibi sync` reported a requirement file it could not extract (for example an unknown `status`), restoring the exact committed file with `git checkout`, or fixing only its status, made every later `kibi sync` demand a complete inventory for it, while a status-only `kb_upsert` on the same file was accepted and then failed the next sync. Now the restored file syncs cleanly, and `kb_upsert` and `kibi sync` judge such a file by the same rule.
  - `kibi sync` keeps, with each source it cannot extract, the semantic source hash the source last compiled with. When the source compiles again with the same prose, it keeps the legacy treatment; changed prose still needs the inventory, as before.
  - `kb_upsert` of a requirement the store does not hold judges the write by what the last sync recorded for its file: a legacy file that missed the store's first compilation, or one whose prose is unchanged since it last compiled, may be written without an inventory; a file written after the first compilation needs one. A status-only `kb_upsert` that closes a legacy requirement whose status failed the first sync is now accepted, matching what `kibi sync` accepts after `kibi migrate` maps that status.
  - A branch store where an earlier version already recorded such a failure has no record of the prose that last compiled, so that requirement still needs its inventory there.

- 69c9ea7: Non-ASCII text such as `§`, `¶`, `–` or accented letters now keeps its characters when Kibi runs under a POSIX or other non-UTF-8 locale. Before, the store held U+FFFD replacement characters for every non-ASCII byte, `kb_query` and `kb_search` returned them, and the next `kb_upsert` of an entity wrote them back into its authored file, even into fields the write did not touch. Run `kibi sync --rebuild` once after upgrading to replace corrupted text in the store; authored files that a write already rewrote need their text restored by hand.

  The SWI-Prolog child now switches its standard streams and default file encoding to UTF-8 before loading the KB module, one-shot goals travel to it as base64 of their UTF-8 bytes instead of a raw environment value, and Prolog output is decoded with a streaming UTF-8 decoder so a character divided between two output chunks stays whole.

- Updated dependencies [2057e51]
- Updated dependencies [69c9ea7]
  - kibi-runtime@2.16.4

## 3.14.2

### Patch Changes

- d332f57: Fixes found by evaluating search and migration on a test project. A `kb_apply_plan` migration response no longer repeats every remaining review action: on a large KB it went from about 2 MB to a short digest, and the full plan stays one `kb_status`, `kb_check` or `kb_coverage` call away. `kibi migrate` no longer plans a second `kibi sync` that the `kb_status` plan does not have. `kb_search` gives words written in backticks (`canExport(user)`) more weight, so a requirement that names them among other things is no longer dropped, and an unlinked fact that disagrees with a governing requirement's fact now names the fact that holds.
  - After an applied migration, `remainingPlan` is a `kibi.migration-plan-digest.v1`: the merged plan's hash, status, expected snapshots, scope, summary and diagnostics, every automatic action in full, and the other actions counted by code, safety and state. It cannot be applied; the `kibi migrate --apply-safe` summary reads it as before.
  - `kibi migrate` adds `migration-sync` after a schema upgrade only when sources are rewritten or the status plan has no compile or resync after the upgrade.
  - Intent search weighs the tokens of the question's backticked code spans twice in its lexical score, for the whole question and for each clause.
  - An `ungoverned` predicate fact that shares the predicate, namespace and declared key arguments with a governing requirement's fact, with other arguments or polarity, carries `overriddenBy` (`fact`, `requirement`, `claim`), and the answer note names the pair.

- 39fbe11: A requirement updated with `kb_upsert` now states its new meaning in its Markdown body too. Before, an update that changed `semantic_text` without sending `document.body` left the old statement in the body, and `kb_search` quoted that old statement as the current decision, so a later agent could revert a change that was correctly recorded.

  `kb_upsert` (and plan application, which renders documents the same way) replaces the non-context part of a requirement's body with the new `semantic_text` when the write changes it and sends no body. Context, Rationale, Source and the other context sections are kept byte for byte. An update that leaves `semantic_text` unchanged keeps the body as before.

- Updated dependencies [d332f57]
  - kibi-runtime@2.16.3

## 3.14.1

### Patch Changes

- b51910d: Requirements with a legacy `status: implemented`, `done` or `completed` no longer vanish from the KB after `kibi migrate --yes`: the migration maps them to `closed` with the tag `implemented` and says so. When a requirement still cannot be compiled, `kibi migrate` reports the migration as incomplete and names the file and the fix instead of claiming it is done, `kb_check` blocks on the file and `kb_status` stops reporting the KB as fresh. `kb_upsert` on such a requirement is judged against its file, so a write that would leave it without a proposition inventory, or still uncompilable, is refused before anything is written.
  - `kibi migrate` plans an automatic `req_status_delivered_map` action (id `req-status-delivered-map`) that rewrites only the `status` line and adds the `implemented` tag; `--yes` applies it, prints `Mapped legacy status ... on N requirement(s)` and records `legacyStatusesMapped` in the audit. Unknown statuses stay `req_status_vocabulary_map` review actions whose evidence carries the extraction error.
  - `kibi migrate --yes` prints `Migration incomplete: ...` with one line per uncompiled requirement instead of `Migration complete` while such work remains; the exit code stays 0.
  - `kibi sync` records each authored file it could not extract (with its hash) in the sync cache. `kb_status` reports a blocking `source_extraction_failed` stale reason, `syncState: stale` and `dirty: true` while the file keeps those bytes. `source-relationship-parity` now says the file cannot be compiled and how to fix it. A legacy requirement that missed the first-sync baseline because its status did not compile keeps that baseline once its status is mapped.
  - `kb_upsert` of an entity the store lacks but whose authored file exists reads that file's front matter as the stored state for the proposition-complete, origin and ledger checks, renders and extracts the result before writing, refuses a write that would leave the file uncompilable, and returns a warning naming the file it updated.

## 3.14.0

### Minor Changes

- d960810: A file with no linked symbols is no longer read as a file no rule covers. Before such a file is edited, the Claude Code and Codex hooks name the current requirements whose titles share the file's path words, and a `kb_check` scoped to the file reports the same candidates, so an agent changing `coach-dashboard.html` is pointed at the coach inbox requirement instead of concluding there is no knowledge-base impact. Agents are also told that recording the behavior a change adds is part of finishing it and needs no permission.
  - `kibi-agent-core`: new `requirement-candidates` module (`pathTopicWords`, `rankRequirementCandidates`, `requirementCandidatesForPath`); `unownedSourceNote` takes the candidates, says that no link does not mean no rule, and drops candidates rather than exceed the snippet budget.
  - `kibi-cli`: an impact-enabled `kb_check` emits `source_file_unowned` (`info`, non-blocking) for each file in `sourceFiles` that no manifest symbol links to a requirement, including files Kibi does not extract symbols from (HTML templates), with `evidence.candidates`. The unlinked-symbol `symbol_semantic_review_needed` suggestion now says recording the behavior needs no permission.
  - `kibi-claude`, `kibi-codex`: the unlinked-file edit note names candidate requirements. The Claude Code session-start context no longer says unlinked files get no context, and says recording new behavior needs no permission; ZCode's session-start context says the same.
  - `kibi-usage` skill 2.19.0: record new behavior without asking; confirm the candidates an unlinked-file note names.

### Patch Changes

- 445ced0: Bootstrap no longer plans a declared intent claim as a new requirement when it only restates a requirement that is already in the knowledge base. A claim whose statement or excerpt matches an existing requirement's title, its semantic text or one of its sentences (ignoring case, whitespace and punctuation) is counted as already in the KB and names that requirement; a claim that comes close without matching is still planned, with a diagnostic naming the requirement to review. MCP tools that reject their input now return the same error code the CLI does (for example `VALIDATION_FAILED` for a clause that is not a verbatim fragment), in `structuredContent.error`, instead of a plain text failure.
  - `kb_plan_bootstrap`: before planning an `intent` claim, the planner reads every current requirement (`kb:current_req/1`, projected to id, title and `semantic_text`) through the engine it already uses for existing ids, only when intent claims are declared. A normalized exact match of the claim's `statement` or `excerpt` against the title, the whole semantic text or one sentence of it adds an `entity_exists` row with `matchedId`, `matchedBy: "restatement"` and `matchedField`, and the per-source accounting counts it as already in the KB. A token-set Jaccard of 0.8 or more (the entity-context restatement threshold) without an exact match keeps the candidate, adds `possible_restatement:<id>` to its evidence and emits a diagnostic. Requirements are compared in id order, so the plan hash stays stable for the same KB and context.
  - MCP `addTool`: an `InputError` or `OperationError` thrown by a handler (matched by class, or by name and an upper-case `code` when bundled separately) returns `isError: true` with a protocol 1 error envelope (`status: "error"`, `error: { code, message, retryable }`) and the text `Tool <name> failed: [<code>] <message>`, matching the CLI JSON route. Errors without a Kibi code still raise `Tool <name> failed: …`.
  - `kibi-runtime` exports `codedErrorOf` and `CodedErrorFields`.
  - Skills: `kibi-bootstrap` 3.14.0 (claims that restate a current requirement count as already in the KB; review "closely restates" diagnostics before approval).

- 80b7fcc: The first commit after `kibi migrate` no longer fails the pre-commit hook on its own changes. Migrate now refreshes `.kb/symbol-coordinates.yaml` whenever it rewrites or moves `.kb/symbols.yaml`, so `kibi check-generated --staged` finds no drift, and `kibi check --staged` no longer charges that commit with symbols the migration only marked `legacy-link`. A symbol you add or relink in the same commit is still checked in full.
  - `kibi migrate --yes` and the `symbol-legacy-link-mark` plan action refresh coordinates the way `kibi sync --refresh-symbol-coordinates` does when the run changed the symbols manifest or its coordinates, rebind the pending-source receipt of a moved, untracked manifest, and print the refresh. A failed refresh leaves the migration applied and prints the manual step.
  - `kibi check --staged` treats a commit as carrying a migration when the staged `.kb/manifest.json` has a newer `schemaVersion` than the base or the commit removes the legacy `.kb/config.json`. In such a commit, a symbol record that differs from its base only by an added `granularity_reason: legacy-link` or `review:context-missing` tag is not counted as changed, and the output says so in a `Migration commit:` line beside the `Baseline:` line.
  - The rename-aware staged baseline also pairs a deleted knowledge file with an added canonical file of the same name when the pairing is unambiguous, so a small file that the migration both moved and rewrote below Git's rename similarity is still compared with its old content.

- Updated dependencies [445ced0]
- Updated dependencies
- Updated dependencies [fcae317]
- Updated dependencies [d960810]
  - kibi-runtime@2.16.2
  - kibi-core@0.22.2

## 3.13.0

### Minor Changes

- a26ba8c: A firm requirement or ADR can no longer be reworded in place by an agent. `kb_upsert` refuses to change its title, statement or ADR body, or to lower its firmness, unless the write cites new words from the person who owns the rule, and `kb_check` reports the same change made directly to the file. Context sections, tags, status and links stay editable, and superseding with a new firm decision still works as before.
  - `kb_upsert` (dryRun and `kb_apply_plan` steps included) rejects an in-place claim change of a current firm decision without a new `origin.ref` (or `approval_ref` on a requirement): `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its <fields> in place`.
  - New canonical `kb_check` rule `decision-firm-edited` compares current firm decisions with `HEAD` and blocks a changed claim that cites no new human words; it reports nothing outside a Git checkout or before the first commit.
  - A requirement's claim is its title, its `semantic_text` (or the statement its body derives); an ADR's claim is its title and body. Lowering firmness or replacing the origin with an agent's counts as a change.
  - `kibi-usage` skill 2.18.0 tells agents not to edit firm decisions in place; the `firmness` input schema description now states the origin-derived default and the edit rule.

### Patch Changes

- f618517: kibi-mcp no longer writes progress text into its JSON-RPC stream. Applying a migration plan with `kb_apply_plan` (compiling a branch store, upgrading the KB schema, ensuring a branch) printed the same progress lines as `kibi sync` and `kibi migrate` to stdout, which an MCP client reads as protocol and reports as parse errors; strict clients could drop the connection. Those lines now go to stderr.
  - `startServer` routes `console.log`, `console.info` and `console.debug` to stderr before the stdio transport connects; the transport keeps writing JSON-RPC to stdout.

- Updated dependencies [a26ba8c]
  - kibi-runtime@2.16.1

## 3.12.0

### Minor Changes

- cd4723e: Rules a person wrote or imported are no longer treated as an agent's own default choice when they carry no `firmness`. A requirement or ADR without `firmness` now reads as `firm` unless an agent wrote it, so an agent asks before replacing it, and bootstrap records the rules it imports from your documents as firm with a reference to the passage. The usage skill now treats any request that conflicts with a recorded rule as a question: the agent names the rule and asks, whatever the rule's firmness, and changes it only when the person says so. Run `kibi migrate --yes` to move a KB to schema 10; existing supersedes are acknowledged and no source file is rewritten.
  - `effectiveFirmness` takes the entity's origin: an absent value is `default` for `origin.kind: agent` and `firm` otherwise (human, import, migration or no origin). `kb_query` rows and `kb_search` answers show the derived value.
  - Hook snippets label a current firm decision `[firm: ask before changing]` (was `[firm]`) and no longer label retired decisions. The Claude Code and ZCode session-start context adds one sentence: a request that conflicts with a recorded requirement or ADR is a question, so the agent names the rule and asks before changing the code or the rule.
  - `decision-firm-superseded` applies to origin-derived firm targets; `decision-firm-unreferenced` still applies only to an explicit `firmness: firm`.
  - KB schema 10: the `firmness-from-origin-v10` step and the automatic `firm_supersede_acknowledge` plan action record pre-existing supersedes of such decisions in `.kb/manifest.json` `firmSupersedeAcknowledged` (`FROM -> TO`); only listed edges are exempt, and never an explicitly firm target.
  - Bootstrap intent-claim and normative-markdown requirement steps write `origin: {kind: import, ref}` and `firmness: firm`.
  - Skills: `kibi-usage` 2.17.0 (conflicting request means ask; firmness from origin; write firmness explicitly), `kibi-bootstrap` 3.13.0 (imported rules are firm imports, including hand-authored follow-ups).

### Patch Changes

- f14031f: Several fixes found by evaluating search on a test project. In Claude Code, a `sed -i` whose script contains `|` or `;` now gets its edit context before it runs, as `perl -pi`, `tee` and `>>` already did. A `kb_search` question that names a file path no longer drifts to whatever matches the path's words, and the reply suggests passing the path as `sourceLocations`. A requirement's dangling `text_ref` can be cleared with `kb_upsert` and only its title, status and `text_ref: ""`, without sending its proposition ledger again.
  - `commandEditPaths` in the Claude hook looks for `;`, `|`, `&&` and redirections outside quotes only, so a quoted sed script or echoed `>` is no longer cut apart or read as a redirection.
  - Intent search removes workspace file paths written in the question from its topic (`questionPaths`), as it already did for `sourceLocations` paths. The search text names such paths and points to `sourceLocations`.
  - The answer note says that a fact in `ungoverned` decides nothing and that a governing requirement's fact holds where the two disagree.
  - `withStoredRequirementSemantics` keeps the stored ledger when an update changes only `text_ref` and the ledger reads its prose from `semantic_text`. A changed title still has to come with the full contract.
  - The `source-path-dangling` suggestion for `text_ref` says how to clear it, and the `kb_upsert` description says an update keeps the properties and relationships it leaves out.

- Updated dependencies [cd4723e]
- Updated dependencies [f14031f]
  - kibi-runtime@2.16.0

## 3.11.0

### Minor Changes

- 79c843e: `kb_query` can now return a requirement's prose. Entity rows carry only front matter, so an agent that found a stale sentence in a requirement's body had no way to read it before rewriting it. Passing `includeBody: true` with an `id` returns the authored Markdown body of that entity, which `kb_upsert` `document.body` replaces.

  Technical summary: `kb_query` accepts `includeBody` (boolean, default false), refused without `id`. The answer gains `body: { id, path, text, truncated? }`, read from the entity's authored `.md` source inside the workspace (front matter stripped, cut at 32 000 characters); `text` is null for entities without such a document. The text content appends the body. The `kb_query` output contract and the frozen MCP tool-list fixtures include the new field and property.

### Patch Changes

- f73e921: `kb_plan_bootstrap` on a repository that already has a knowledge base now plans the intent claims the agent declares instead of returning an empty handoff. Claims already in the knowledge base are counted as such, the rest form a plan that `kb_apply_plan` applies after approval, so an agent no longer has to compile and write each claim one at a time. The per-source claim accounting now says why each claim was not planned, and the seeded handoff tells the agent what to do with its claims.
  - `attached_seeded_handoff` keeps discovered candidates (repository documents, symbols, tests) off but plans declared `intentClaims`, deduplicated against existing entity IDs. A plan holding only claim-derived candidates has `applyBlocked: false` and can be `ready`; without declared claims, or when none can be planned, the result stays a `handoff`.
  - The CLI route now reads existing entity IDs from the engine on an attached root (it already started the engine for status), so claims already in the KB are reported as `entity_exists` there too instead of being planned again.
  - `Knowledge source …` diagnostics split the not-planned count by reason: suppressed by the activation mode (new `suppressed_by_activation` rows in `suppressedCandidates`, one per claim), another `suppressedCandidates` row, a `sourceOnlySignals` follow-up, or diagnostics only. The counts add up to the declared total.
  - Seeded `handoffMessage`, `recommendedActions` and the prompt block name the next step for declared claims: apply the plan when there is one, otherwise compile each remaining claim with `kb_compile_intent`.
  - `kibi-bootstrap` skill 3.12.0 covers the seeded path and the new accounting.

- 2c7b2e7: Fixes from upgrading a test project to 2.22: the staged gate no longer charges a merge commit for files it takes unchanged from the merged branch, it blocks a requirement whose semantic inventory drifted from its prose, it lists every missing symbol, unclosed front matter fails `kibi check`, stale `text_ref` paths are found and migrated, `kibi doctor` and `kibi migrate` explain how to wire `kibi merge-driver`, and the `kibi migrate` preview separates migration steps from the quality backlog.
  - `kibi check --staged` during a merge commit (`MERGE_HEAD` present) compares the staged tree with a base that takes every file the merge copies unchanged from a merged parent, so only what the merge itself resolved or edited is judged. The output says how many files were skipped this way. The staged snapshot exposes them as `mergeInherited`.
  - `kibi check --staged` blocks a staged requirement that declares a semantic inventory contract (in the staged file or in `HEAD`) when the next `kibi sync` would reject it for proposition-complete ingestion, naming the contract errors and the `kibi migrate` repair.
  - `symbols_manifest_stale` and `kibi_impact_evidence_missing` Detail lines name every symbol instead of six plus "… and N more".
  - Front matter delimiters must be whole `---` lines. A `---` glued to the last value no longer closes the block (the file now fails with "Missing closing --- delimiter" instead of passing `kibi check`), and a `---` inside a value, such as a Markdown table separator in a quoted `semantic_text`, no longer cuts the block short.
  - `source-path-dangling` also covers a `text_ref` shaped like one workspace file path that names no file. `kibi migrate` (`source_path_rewrite`, evidence `field: text_ref`) rewrites a pre-canonical knowledge path to its `.kb/` file; any other value, and a `text_ref` that is a requirement's semantic source, becomes a review for a person and is never removed.
  - `kibi doctor` warns ("Manifest merge driver") when `.kb/symbols.yaml` is not routed to `merge=kibi` or `merge.kibi.driver` is unset, and a completed `kibi migrate` prints the same setup.
  - The `kibi migrate` text preview shows migration actions apart from the quality backlog (`quality_*`, `coverage_*` and check review codes), counted per code; `--backlog` lists each one. `--format json` is unchanged.

- a484fa4: Fixes five places where Kibi accepted input it could not handle later, or reported more than it should. A schema 8 migration no longer writes a requirement file that `kibi sync` cannot read when the requirement body contains Markdown table separator rows or a horizontal rule. `kb_upsert` now refuses an update that would leave a current requirement without a complete proposition inventory, so the failure shows up at the write and not at the next sync. `kb_compile_intent` and `kb_model` reject supplied clauses that do not occur in the prose instead of turning them into propositions over unrelated text, `must-priority-coverage` no longer reports retired requirements, and applying a plan that is not ready says what its status is and how to fix it.
  - Schema 8 `semantic_text` pin: `sliceFrontmatter` accepts only a whole `---` line as the opening and closing frontmatter delimiter. `withTopLevelField` writes a value containing `---` as a double-quoted scalar with every second dash of the run escaped (`\x2D`), so a reader that splits on any `---` still finds the frontmatter intact, and it splits and parses the written document again, returning `null` (the pin is skipped with a reason) unless the frontmatter and body read back unchanged.
  - `kb_upsert` on a stored requirement also checks the proposition-complete boundary on the stored status, prose and ledger with the payload's fields on top, which is how the authored file will read after the write. A write that makes an inventory-less requirement current, or changes the prose sync checks, fails with `Proposition-complete ingestion failed: <id> would be written as a current requirement without a complete proposition inventory (...)` and names `kb_model` mode `analyze` with the requirement's id, or superseding it. A requirement that was already current with the same prose keeps accepting updates. The `kibi sync` failure for a requirement with no inventory now points to `kb_model` mode `analyze` with its id, or superseding it, because `kibi migrate` re-derives only inventories that already exist.
  - Supplied `clauses` must be verbatim fragments of the prose (whitespace may differ); otherwise the call fails with `VALIDATION_FAILED` naming each clause. The `clauses` descriptions in the `kb_compile_intent` and `kb_model` input schemas say so. A clause the prose does not contain never gets a length-based slice of the prose as its span.
  - `must-priority-coverage` (`coverage_gap/2`) skips requirements that another requirement supersedes, that have a retired status (`deprecated`, `superseded`, `archived`, `removed`, `deleted`, `rejected`), or that are `closed` without the `implemented` tag.
  - `kb_apply_plan` on a plan that is not ready keeps the message `only ready plans may be applied` and adds the plan's status and the remedy: resolve `ontology_gap` and `missing` propositions or write the requirement with its inventory contract for `needs_resolution`, resolve the contradiction for `blocked`, supply context for a bootstrap plan in `needs_context`.

- e525d50: A `kb_check` scoped to the files an agent just changed now answers about those files. Advisory findings from elsewhere in the knowledge base are counted in one line instead of listed in full, so a check after a small edit stays small. A changed function in a file that no requirement owns is now named as having no recorded intent, with the calls that link it to an existing requirement or record a new one.
  - `kb_check` with `sourceFiles`: `qualityDiagnostics[]` keeps the impact findings, findings on the checked files, on their manifest symbols and on the entities those symbols link to. The rest is one `scoped_check_omitted_quality` info diagnostic with per-rule counts, which is not turned into a migration-plan action. `kb_check` without `sourceFiles` is unchanged.
  - `symbol_semantic_review_needed` on a changed behavioral symbol in a file with no traceability-linked manifest symbol says no recorded intent covers it and suggests `kb_search` with the file as source location, then `kb_upsert` of a requirement with a scenario and an `implements` link, unless behavior is unchanged. Files with linked symbols keep the linked-coverage review wording.

- 526a585: `kb_search` answers no longer hide a requirement's clauses: a governing requirement lists up to eight linked facts, the fact the question matched first and the constrained subject last, and when facts are left out it says how many and gives the `kb_query` that lists them all (`moreFacts`). Before, the list stopped at four facts in stored order, so a requirement's newest clause could vanish from the answer with only `truncated: true` to show for it. Questions that name a code identifier or a file now match on the words that matter: `canExport` is read as "can export", and a path the call also passes in `sourceLocations` no longer dilutes the question. `kb_model` mode `predicates` names the stored decisions a proposed rule would contradict even when no `requirementId` is given, and its relationship plan's `logicClaims` manifest now includes the requirement's stored clauses.

  Technical summary: `buildSearchAnswer` sorts each governing requirement's fact links by matched-seed rank, then grounding links (`requires_*`) before `constrains`, keeps `SEARCH_ANSWER_LIMITS.factsPerRequirement` (8), and sets `moreFacts: { count, ask }` when the limit or `fitSearchAnswer` cuts facts. Intent search splits camelCase identifiers into words (entities keep the joined token too) and removes the `sourceLocations` paths from the query text before tokenizing and lexical candidate loading; the repository gold set is unchanged (recall@3 0.909, abstention precision and recall 1). `handleKbSuggestPredicates` runs `candidateDecisionConflicts` whenever no hash-bound plan exists, appends the conflicts to the text summary, and merges the stored `logic_claims` into `logicClaims` and `relationshipPlan.logicClaims`. The semantic advisor reads `text_ref` as prose only when `semantic_text` is unset, so a reference such as `intake/batch-4` no longer raises a numeric-cardinality signal. `kb_search` text adds a rephrasing hint on abstention and points contradiction questions at `kb_check` `domain-contradictions` and `kb_model` `decisionConflicts`; `kb_model` mode `analyze` puts the claim-key drift warning in its text; the predicate-shape error names `kb_model` mode `predicates` instead of the catalog name. `kb_graph`, `kb_find_gaps` and `kb_coverage` drop mtime-only stale reasons whose content matches the compiled hashes, as `kb_status` already did. kibi-runtime and kibi-mcp are bumped because they bundle and serve the CLI operations.

- a580285: The first commit after `kibi migrate` moves a legacy knowledge base into `.kb/`, and the pre-commit hook used to refuse it with one `symbol-coverage` violation per manifest symbol, because every moved file looked new. `kibi check --staged` now compares a moved knowledge file with its committed content at the old path, so the commit is judged on what it changed inside those files, not on findings they already had. Records the commit adds or edits are still checked, and full `kibi check` still reports the older findings.
  - `captureStagedSnapshot` builds the staged base with `renameResolutionBase`: for each rename Git detects whose old path is outside `.kb/` and whose new path is the same kind of canonical knowledge file (an entity document into the `.kb/` lane of the same name, or `symbols.yaml` / `symbol-coordinates.yaml` onto the canonical file), the base tree carries the old content at the new path and drops the old path. The snapshot lists them as `renameResolved`.
  - Staged symbol-manifest evidence already reads its baseline from the snapshot base, so `changedEntityIds` after a pure move contains only the records the commit rewrote, and `symbol-coverage` runs only for them. The `minLinks` ownership gate for changed source symbols is unchanged.
  - The staged output starts with `Baseline: HEAD with N staged knowledge rename(s) into .kb/ resolved ...` when the rename base was used, and a commit with nothing left to judge says `No staged changes beyond the resolved renames.` A staged merge commit's note is now also printed when no source symbols changed.
  - Renames inside `.kb/`, renames into a different lane and edits to files that were already canonical are compared with HEAD as before.

- Updated dependencies [f73e921]
- Updated dependencies [2c7b2e7]
- Updated dependencies [79c843e]
- Updated dependencies [a484fa4]
- Updated dependencies [526a585]
- Updated dependencies [a580285]
  - kibi-runtime@2.15.2
  - kibi-core@0.22.1

## 3.10.1

### Patch Changes

- f45465a: `kb_model` mode `analyze` with the `id` of a stored requirement now warns when the analyzed prose drops a clause the stored ledger has grounded. Before, analyzing a requirement's title while its stored `semantic_text` was worded differently returned a clean receipt, and only the `kb_upsert` that followed failed with `modeled proposition claim_keys must match logical grounding target claim_keys exactly`, with no hint which key or fact was involved. Now the receipt's `warnings` carry a `Claim-key drift against the stored ledger` entry naming the stored modeled clauses the analysis no longer states, the facts that ground them, the clauses the analysis adds, and the remedy (keep the stored `semantic_text` wording, re-ground the facts with the new keys first, or supersede). The proposition-complete error itself now lists the modeled keys no grounding fact declares and the grounding facts whose keys the ledger dropped, with the same remedy, so a write refused for this reason explains itself.

  Technical summary: `storedLedgerDriftWarning` (new `semantic-advisor/stored-ledger-drift.ts`) loads the stored requirement through `loadEntities`, compares its `semantic_inventory` entries with `status: modeled` against the receipt's propositions and reads the `requires_property`/`requires_predicate`/`requires_rule` targets with their `claim_key` in one Prolog query; `executeSemanticAdvisor` calls it only when `id` is given for a `req`, over `context.prolog` or the lazy `ensureProlog`, and treats an unreadable store as no warning. `groundingClaimKeyError` appends `claimKeyMismatchDetail` to the exact-match error. The `kibi-usage` skill (2.16.1) recipe for changing a grounded requirement's text says to analyze with the requirement's `id` first. kibi-runtime and kibi-mcp are bumped because they bundle and serve the CLI operations and the skill.

- 0397796: `kb_query` over MCP now says when it answered from a branch store that was never compiled. Before, asking for an entity by id on a fresh branch returned "No entities found" with no warning, while `kb_search` on the same store already named the uncompiled store, so an agent could read the empty answer as "this requirement does not exist" and re-create it. Now the `kb_query` answer carries the same `branchStore` notice and the result envelope raises the `branch_store_not_compiled` warning, pointing at `kibi sync`.

  Technical summary: the MCP `kb_query` tool handler now receives the operation context the runtime opened for the call (`handleKbQuery(prolog, args, context)`, mirroring `handleKbSearch`), so `createDiscoveryContext` carries the branch attachment that `executeQuery` needs to compute `uncompiledSearchNotice`. The `ToolsRuntime` type gains the optional `context` parameter and the fresh-branch consumer test asserts the notice, the warning diagnostic and the text hint before compilation, and their absence after `kb_apply_plan` compiles the store.

- c533144: The schema upgrade in the `kb_status` / `kibi status` migration plan now declares everything `kibi migrate --yes` writes: coarse symbol links it marks `legacy-link` and the other source rewrites appear as their own actions with their own files, and `.gitignore` is listed on the upgrade itself. Approving the upgrade without those actions is refused instead of rewriting files the plan never named, and the apply result now says what the migration changed. `kb_upsert` of a non-decision entity with `firmness` now names the field, and pre-schema-9 knowledge bases are told that the schema upgrade acknowledges existing supersedes.
  - `buildActionsFromStatus` takes a `planSchemaUpgradeSources` planner; `kb_status` passes the schema 6 migration fragment (the planner `kibi migrate` uses), so actions such as `symbol-legacy-link-mark` (bound to the `.kb/symbols.yaml` hash), `entity-origin-backfill` and the lifecycle repairs join the plan and `schema-config-upgrade` depends on them. While the upgrade still moves legacy knowledge or waits on an operator, it lists `.kb/` and explains why in `evidence.sourceRewrites`.
  - `migrateCommand` returns a run summary built from the audit record; `kb_apply_plan` uses it for the upgrade's `actionResults[].detail` (schema versions, legacy-link marks, origin backfill, lifecycle repairs, whether `.gitignore` changed). `updateGitIgnore` reports whether it changed the file.
  - The migration audit record stores the pre-run schema warning as `preMigrationWarning` instead of `warning`.
  - The `supersedes-reason-missing` suggestion adds a sentence on KBs whose manifest is below schema 9.
  - Upsert validation rewrites AJV's `must NOT be valid` for type-restricted fields into `<field> is only valid on <types> entities`.

- Updated dependencies [f45465a]
- Updated dependencies [c533144]
  - kibi-runtime@2.15.1

## 3.10.0

### Minor Changes

- 5ad4319: Requirements and ADRs can now say how firmly they were decided, so a later agent knows whether it may change a decision on evidence or must ask a human first. Mark a rule a person stated `firmness: firm` (it must cite their words in `origin.ref`, or `approval_ref` on a requirement), a guess `firmness: exploratory`, and leave the rest unset (`default`). `kibi check` now blocks a firm decision without that reference (Kibi checks that it is present, not that it is genuine), a decision that is not firm superseding a firm one, and a current requirement or ADR that supersedes another without a `## Why this changed` section naming the evidence. `kb_search` and `kb_query` show the firmness of each decision; the editor hooks label firm and exploratory ones.

  Migration: this is a hard rollout with KB schema 9. Run `kibi migrate --yes` once; it records every supersede edge that predates the rule in the manifest (`supersedesReasonAcknowledged`, as `FROM -> TO`), so those do not block, and an advisory `supersedes-reason-acknowledged` diagnostic counts them. No source file is rewritten and no reason is invented. New supersedes must explain themselves, including a new one on an acknowledged decision.

  Technical summary: new optional `firmness` property (`firm` | `default` | `exploratory`) on `req` and `adr` in the JSON schema, the `kb_upsert` input schema, the markdown extractor and the Prolog entity schema; the schema rejects it on other types. `kb_upsert` judges firmness as it will be written: an update that omits `firmness` keeps the stored value (also in the compiled store), and a write that leaves a decision firm without a reference is rejected. `decision-firm-superseded` checks every superseder, retired ones included, so a chain cannot launder a firm decision; shard edges from deleted entities are ignored. New rules `decision-firm-unreferenced`, `decision-firm-superseded` and `supersedes-reason-missing` (canonical, blocking) and `supersedes-reason-acknowledged` (info) read authored requirements, ADRs, front-matter `supersedes` links and relationship shards, so they agree before a sync. `LATEST_KB_SCHEMA_VERSION` is 9; the `decision-firmness-v9` migration step and the `supersedes-reason-acknowledge` fragment action write only `.kb/manifest.json`. Search answer rows and `kb_query` results carry the effective firmness of requirements and ADRs; hook snippets append `[firm]` or `[exploratory]`. The `kibi-usage` skill gains a "Decision firmness" section.

- adac6d1: `kb_delete` (and `kibi delete`) now treats a returned deletion plan as a result instead of an error. Deleting an entity authored in a Markdown or YAML file returns `outcome: "plan_returned"`, an empty `errors` list and a `nextActions` entry whose `input` is the exact `kb_apply_plan` call (`{plan, approvedPlanHash}`) to run unchanged; an authored requirement returns `outcome: "supersession_required"` with a `kb_upsert` supersession template. The `approvedPlanHash` input now works: repeating the delete with the plan's hash applies the freshly computed plan in one call, and a stale or different hash fails with `DELETE_PLAN_HASH_MISMATCH` without writing. A new `dryRun: true` input previews relationship and direct entity deletes (counts, source writes with hashes, skipped effects) without touching sources or the store.

  Technical summary: `executeDelete` builds `nextActions` for the authored plan path, lists only real per-id failures in `errors` (plus any resolved non-authored id the plan does not cover), and on a matching `approvedPlanHash` delegates to `executeApplyPlan` under the lock it already holds, which gained an optional `onCommitted` callback so a post-commit failure is still classified as committed. Relationship deletes gain a dry-run branch after preflight that renders shard and authored-source patches without writing, using the new `planRelationshipShardRemovals` (which `removeRelationshipsFromShards` now wraps). The `kibi.kb_delete.v1` result adds optional `outcome`, `dryRun`, `wouldDelete`, `planHash`, `sourcePaths` and `recoveryJournalId`; the input schema adds `dryRun` and documents `approvedPlanHash`. MCP contract fixtures, the MCP, CLI and error references, and the bundled kibi-usage and kibi-traceability skills (with their host mirrors) are updated.

### Patch Changes

- e9b50db: A clean `kibi check` now means the next commit passes `kibi check --staged`, and the staged gate no longer passes symbol coverage that the full check rejects. `kibi check --staged` runs the full-check `symbol-coverage` rule on the staged knowledge for every changed symbol, so a test that verifies a requirement directly no longer counts once that requirement has a scenario. Full `kibi check` adds the blocking rule `symbol-granularity`, which judges every linked symbol against its source file the way the staged gate does, so coarse links, including symbols whose title the extractor never produces, surface before a later commit trips over them; existing knowledge bases can see new violations (see Migration below). Source analysis for symbol checks no longer builds a TypeScript program over the default library files for every file, so the rule adds a few seconds to a full check, and the staged gate and coordinate refresh get faster too. `kibi sync --refresh-symbol-coordinates` no longer binds coordinates to a private class member that the staged extractor never produces; it lists the symbol as failed and says to re-point it to the public owner or remove it.

  Technical summary: `kb.pl` adds `changed_symbol_no_req_coverage/2`, which restricts `symbol_no_req_coverage/2` to the `changed_symbol/1` overlay facts plus symbols whose staged manifest entry changed, and `checks.pl` adds `check_changed_symbol_coverage/2`, which renders those as `symbol-coverage` violations; the staged flow in `check.ts` calls it through `validateStagedSymbolCoverage` next to `validateStagedSymbols` and creates the temp KB whenever a symbol changed, including manifest-only edits. The rule registry adds the TypeScript rule `symbol-granularity`, evaluated in `executeCheck` by `collectSymbolGranularityViolations`, which reuses `createSymbolGranularityDiagnostics` with every working-tree declaration as a candidate, analyzes only the source files of symbols the rule judges, honours allowed `granularity_reason` values and skips files the analyzers cannot fully analyze; the `kb_check` `rules` enum gains the name. Granularity diagnostics now carry `entityId`, `source` and evidence, and name titles the extractor does not produce. The built-in ts-morph v2 extractor creates its project with `noLib`, `noResolve` and no `types`: it reads only syntactic diagnostics, which are unchanged, and per-file analysis drops from roughly 75 ms to a few milliseconds. The ts-morph coordinate enricher skips private class members and records a transient `coordinateRefreshFailure` that sync prints as the failure reason and never writes to the manifest. The unused `checkSymbolCoverage` helper and its stale "not traceable to any functional requirement" message are removed. kibi-runtime is bumped because it bundles the CLI operations that kibi-mcp serves.

  Migration: `symbol-granularity` is canonical and blocking, so `kibi check`, `kb_check` and CI fail until its violations are fixed. A symbol violates it when it has `implements`, `covered_by` or `executable_for` links, no allowed `granularity_reason`, and its source file has a narrower behavioral declaration: a member of the symbol's title (a class symbol while its methods exist), or any declaration when the title names nothing the extractor produces (a non-exported helper, a private class member, a removed or renamed declaration). Run `kibi check --rules symbol-granularity` to list them, fix them with `kb_upsert`/`kb_delete` (never by editing `.kb/` files), then run `kibi sync --refresh-symbol-coordinates`:
  - Title the extractor does not produce: re-point the symbol to its public owner, the exported function or class that owns the behavior. Change its `title` to the owner, or, when a symbol for the owner already exists, add the links to that symbol and delete the helper symbol.
  - Class symbol while its members exist: move the links to the narrow member symbols, or delete the class symbol when its members already carry the same links.
  - Coarse ownership that is intended: add an allowed `granularity_reason` (`module-level-behavior`, `config-artifact`, `extractor-miss`, `test-suite` or `legacy-link`).

- c619886: After upgrading to a Kibi CLI whose entity schema changed, `kibi status` / `kb_status` reports each branch store compiled by the older CLI once as stale with `compiler_changed`; `kibi sync`, or applying the freshness plan's automatic resync, clears it. The status migration plan now covers that reason with its automatic `freshness-resync` action instead of a review action, so `kb_apply_plan` can clear it even when it is the only stale reason (before, the plan had nothing automatic to apply). A `kb_upsert` dry run or write of a fact no longer returns a semantic advisor receipt that minted a claim key from the fact's title and reported it as missing; the fact's own derived `claim_key` stays in `normalizedPreview` and the write's `claimKey`.

  Technical summary: `buildActionsFromStatus` plans the automatic `freshness-resync` (`kibi sync`) for a `RESYNC_REASON_CODES` set (the mtime source codes plus `compiler_changed`) and skips those codes when it emits per-reason review actions; `MTIME_SOURCE_REASON_CODES` and status reporting are unchanged. The upsert path runs the semantic advisor and the proposition-complete ingestion boundary only for `req` payloads (`analyzeUpsertSemantics`): a dry run of any other entity type returns `semanticAdvisor: null` and its write result omits `semanticAdvisor`, while requirement receipts, warnings and the contradiction-check readiness are unchanged.

- f82d4f5: Migrating an older knowledge base now needs fewer manual steps: `kibi migrate` marks coarse symbol links as `legacy-link` whatever the schema version, using the same rule as `kibi check --staged`. It offers review actions you can approve by id to map legacy requirement statuses such as `accepted` and to drop grounding links whose claims are no longer modeled. Moved files that Git does not track yet compile on the next `kibi sync`. Legacy copies left beside `.kb/` are removed when identical and otherwise named precisely (stale symbols subset, generated coordinates, ambiguous symbols manifest, real conflict), and `kibi doctor`, `kibi migrate` and the migration plan now report the same finding.

  Technical summary: The legacy-link pass shares `narrowerSymbols` with the staged granularity diagnostics, runs in every migrate path and is planned as the automatic `symbol_legacy_link_mark` action (`symbol-legacy-link-mark`), bound to the symbols manifest hash and listed among the source-rewrite actions. `semantic_inventory_rederive_drop_grounding` is a hash-bound `review` action that re-derives the inventory and removes only the orphaned front-matter grounding links; it applies only through `--approved-action`, and sync stays fail-closed. `req_status_vocabulary_map` carries the suggested status and the latent inventory drift; when drift exists the re-derive action depends on it. Migrate writes pending-source receipts for moved untracked files (Kibi never stages them), and parity violations with `untrackedSources` collapse into one `untracked_knowledge_sources` review action. `planLegacyStorageMigration` reports `removals` and classified `conflicts`, no longer falls back to `documentation/symbols.yaml` when the legacy lanes sit under another folder, and the migration plan evaluates legacy storage even after the legacy config is gone. The `kb_apply_plan` description and contract fixtures mention the approvable review actions.

- 9b7fc88: Agents that read and edit through shell commands (`cat`, `grep`, `sed -i`, a heredoc or a short script) now get the same Kibi context as agents that use the Read and Edit tools: a command that names a requirement-linked file gets its snippet first, and a file the command changed gets the edit context (or, for unlinked source, the `kb_search` call that finds its requirements) and counts toward the stop reminder and the `lookup_before_first_edit` metric. `kb_search` no longer abstains on a question packed with several clauses when one clause matches a requirement, and `kb_search` and `kb_query` on a branch whose store was never compiled raise a warning diagnostic, so an empty answer is not read as "nothing governs this".

  Technical summary: the Claude Code PreToolUse hook now matches `Bash`; it resolves workspace files named in the command (relative to the call's cwd and any `cd` target), shows the read snippet for the first unseen linked file, the direct `.kb/` access note, or the search tip for `grep`/`rg`/`find`, and records the command start in the session journal (`command_started`). PostToolUse for `Bash` lists modified and untracked files with `git ls-files --modified --others --exclude-standard` whose mtime is not older than that start, records them as `edited` events and telemetry rows, and returns the edit snippet or the unowned-source note once per file as PostToolUse `additionalContext`. The SessionStart context says that files without linked symbols get no snippet. Intent search scores each entity against the whole query and against each clause of two or more signal tokens (split at `;`, `:`, `,`, `!`, `?`, sentence ends and spaced dashes) and keeps the best score; single-clause queries rank as before and the repository gold set is unchanged (recall@3 0.909, abstention precision and recall 1). `kb_query` returns the `branchStore` notice on an empty answer from an uncompiled store, and the result envelope turns a `not_compiled` `branchStore` on `kb_search` and `kb_query` into a `branch_store_not_compiled` warning diagnostic.

- Updated dependencies [e9b50db]
- Updated dependencies [df1a59b]
- Updated dependencies [5ad4319]
- Updated dependencies [c619886]
- Updated dependencies [adac6d1]
- Updated dependencies [f82d4f5]
- Updated dependencies [9f2eff3]
- Updated dependencies [0019f9e]
  - kibi-core@0.22.0
  - kibi-runtime@2.15.0

## 3.9.2

### Patch Changes

- c11f6a6: `kb_model` mode `predicates` no longer plans an unlinked predicate fact for a claim the requirement does not state, and it recognises a grounding that was worded differently. When the stored requirement's proposition ledger has no entry for the text, the action is now `extend_requirement` with an empty `applyPlan`, and a warning says to extend the requirement's prose first. When the requirement already links a predicate fact with the recommended candidate's `canonical_key`, the action is `keep_existing_grounding` and `existingGrounding[].matchedBy` reports the match, instead of `provide_argument_bindings` or a pointless `replace_grounding` swap. When no hash-bound plan ran the contradiction analysis, `decisionConflicts` and a warning name the stored decision facts (with their requirements) a complete candidate would contradict, before any write. `kb_upsert` returns the `claimKey` it stored for a written fact that carries `claim_text`, so a writer without a dry run learns the derived key without a `kb_query`. Two further plan defects are fixed on the way: the hash-bound plan of a requirement with several ledger claims now keeps the stored `logic_claims` manifest and merges the new claim into it, where before `kb_apply_plan` refused the plan with a proposition-complete error, and a predicate fact planned from a project `predicate_schema` in a namespace now carries that `predicate_namespace`, where before `kb_check` reported `predicate-schema-conformance` for the written fact.

  Technical summary: `existingClaimGrounding` reads `canonical_key` beside `claim_key` and labels each row with `matchedBy`; the decision block reads the stored requirement contract once, derives a `ledgerState`, and gates `apply_requires_predicate`, `relationshipPlan` and the hash-bound plan on the ledger carrying the claim; `candidateDecisionConflicts` queries the decision-conflict rules (`kb:decision_signatures`, `kb:decision_req_fact`, `kb:bind_key_arguments`, `kb:effective_decision`) for the candidate tuple when `plan` is null; the `kb_suggest_predicates` contract adds the two actions and `decisionConflicts`; `UpsertPayload` adds `claimKey`; the `kibi-usage` skill (2.15.4) explains the new actions; `groundingPlan` merges the stored `logic_claims` into the requirement step; `predicateSchemaFromEntity` and `schemaForCandidate` keep `predicate_namespace`, and `buildPredicateApplyPlan` writes it on the planned fact. kibi-runtime is bumped because it bundles the CLI operations and the skill that kibi-mcp serves.

- e653c1d: The `ask` call on a predicate fact in a `kb_search` answer now reproduces that fact's own tuple instead of naming the predicate alone: pasted, `kb_query` returns the fact and only the facts sharing its key arguments (`has_role(alice, admin)` asks `where: { user: "alice" }`, a `permission_rule` asks by actor, action and resource), where before it returned every fact of the predicate. The `predicate_schema` catalog now gives a built-in schema such as `permission_rule` the id that `kb_model` accepts as `schemaId` (`FACT-SCHEMA-PERMISSION-RULE`) together with `stored: false`, so an agent is no longer told `id: null` and no longer looks up an entity that does not exist; project schemas carry `stored: true`.

  Technical summary: `buildSearchAnswer` resolves the schema of each linked or ungoverned predicate fact (project `predicate_schema` of its namespace and name, else the built-in signature) in the round trip that loads the linked rows, and `factDetail` builds `where` over the schema's `key_arguments`, else the argument named `subject`, else the first argument, with the fact's `namespace` when it is not `default`; a fact without a schema, or whose schema does not fit its arity, gets its full positional `args`. `kb.pl` gains `builtin_predicate_signature/3` (catalog id and argument names of a built-in decision predicate), which `discovery.pl` uses for the catalog row and `ask_schema_dict`; every schema row carries `stored`, and the `kb_query` text summary marks a built-in row as not a stored entity.

- Updated dependencies [c11f6a6]
- Updated dependencies [e653c1d]
  - kibi-runtime@2.14.3
  - kibi-core@0.21.1

## 3.9.1

### Patch Changes

- 050c4c0: kibi-mcp 3.9.0 still refused a grounding fact sent with `claim_text` and no `claim_key`, and its `kb_upsert` schema still said `claim_text` requires `claim_key`, although kibi-cli 2.21.0 derives the key. The MCP server loads Kibi's operations from kibi-runtime, which bundles the CLI sources at build time, and kibi-runtime 2.14.1 was built before that change. This release rebuilds kibi-runtime so the derived claim key, the `kibi migrate` receipt and approved-action fixes, and the kibi-usage 2.15.3 skill reach MCP hosts, and bumps kibi-mcp to depend on it.

  Technical summary: release-only change; no source edits. kibi-runtime bundles `packages/cli/src` into `dist/index.js`, so any CLI source change that MCP hosts must see needs a kibi-runtime changeset alongside the kibi-cli one.

- Updated dependencies [050c4c0]
  - kibi-runtime@2.14.2

## 3.9.0

### Minor Changes

- 87747be: A grounding fact (`property_value`, `predicate`, `rule`) no longer has to carry a `claim_key`: send the exact atomic clause as `claim_text` and Kibi derives the key on `kb_upsert`, `kb_apply_plan`, `plannedFacts` and `kibi sync`. A key that is sent must still equal the one derived from the text, so a copied pair keeps its integrity check and a guessed key is refused with the expected value, and a `claim_key` without `claim_text` is refused. Observation and meta facts keep quoting a claim without a key. An evaluation on a test project ended a modeling trace on `claim_key must equal the stable key derived from claim_text` after guessing the key; that failure mode is gone.

  Technical summary: the entity schema and the `kb_upsert` properties schema replace the "claim_text on a non-observation fact requires claim_key" conditional with "claim_key requires claim_text"; `deriveFactClaimKey` in `semantic-advisor/clauses.ts` fills the key in `validateUpsertInput` and in the Markdown extractor before the existing mismatch check. The kibi-usage skill (2.15.3), the modeling cheatsheet and the error reference describe the derived key. Requirement REQ-kibi-review-observation-claim-text is superseded by REQ-kibi-review-observation-claim-text-v2.

### Patch Changes

- f9a8414: `kibi migrate --apply-safe --approved-action <ids>` now applies only the approved actions; before, the id list was ignored and every automatic action of the plan ran, including source rewrites nobody approved. A migration that rewrites an untracked `.kb/` source (re-derived semantic inventory, source path repair, lifecycle repair) now rebinds the file's pending-source receipt, so the next `kibi sync` or `kb_apply_plan` compile no longer refuses it as "Pending source hash drift"; `git add` of such a file now retires its receipt as the docs said it would. A legacy `.kb/config.json` cutover that cannot move its files (a destination such as `.kb/symbols.yaml` already exists) is planned as a blocked operator action with the conflict in its evidence instead of a ready automatic step that fails and takes `branch-store-compile` with it. `kibi migrate --yes --format json` applies every ready automatic action of the printed plan instead of printing it and writing nothing.

  Technical summary: `migrateCommand` reads the Commander option `approvedAction` as well as `approvedActionIds`; `writeFileAtomically` (migration helper) locates the workspace from the `.kb/` segment and calls the new `republishPendingSourceReceipt`; `discoverSourceFiles` skips receipts of Git-tracked paths before the hash check so the existing consume step retires them; `buildActionsFromStatus` plans the legacy storage cutover from `planLegacyStorageMigration` blockers and the compile action depends only on ready predecessors.

## 3.8.0

### Minor Changes

- 1c7ffc3: `kb_search` and `kb_check` now say what they did not find as plainly as what they found. A search whose top match is a fact, scenario or test no requirement owns reports it in `answer.ungoverned` and in the note instead of presenting requirements reached through lower-ranked matches as the top match's; a requirement tying with its own scenario or facts no longer counts as ambiguous; a changed file's requirements surface through the symbols that implement them even when the question shares no word with them; and every page says how many rows it `returned` next to the ranking's total `count`. A check reports `evaluated.rules` and, for `domain-contradictions`, the number of requirement fact pairs it compared, so "no violations" on a KB with nothing to compare is never read as a consistency result.
  - `intent-search.ts`: `queryAnalysis.topRivalMargin` is the margin between the top match and the best match it is not linked to; `ambiguous` reads it. A requirement that a source-located symbol `implements` inherits that symbol's source evidence (`distance: 3`, reason `implemented at the source location`).
  - `search-answer.ts`: `answer.ungoverned` lists matched facts, scenarios, symbols and tests with no owning requirement, with their `rank` and, for typed facts, their `claim` and `ask`; the note leads with the top match when it is one of them.
  - `kb_search`: `returned` (rows on this page) beside `count` (matches in the whole ranking).
  - `kb_check`: `evaluated: { rules, domainContradictions?: { factPairsExamined } }` in the payload and a summary line; `kb_domain_contradiction_pairs_examined/1` in `kibi-core`.

- d316f01: Discovery results on Claude Code are now sent once: `kb_search`, `kb_query`, `kb_status` and `kb_prepare_impact_review` return their structured payload with a short text summary instead of repeating the whole `data` JSON in the text part, which doubled the bytes of every search answer on that host. Other hosts keep the JSON copy because they may hide `structuredContent`, and `KIBI_MCP_STRUCTURED_TEXT=omit` or `embed` overrides the choice on any host. `kb_search` and `kibi search` return 10 ranked rows by default instead of 20; `count` and `truncated` still say how many matches there are and whether to page.

  Technical summary: `embedsStructuredText` in the MCP tool wrapper reads `KIBI_MCP_STRUCTURED_TEXT`, then `KIBI_MCP_HOST` (set by the host launchers), then the client's initialize name, and only hosts known to show `structuredContent` (`claude-code`) drop the embedded JSON. The `kb_search` schema default and executor default are 10.

- 8cc15e7: An agent can now ask "what happens if I write this?" before any fact exists. `kb_upsert` with `dryRun: true` accepts `plannedFacts`, the fact writes `kb_model` planned, stages them with the requirement and previews the batch: the grounding link resolves, the claim key is read from the plan, and a decision conflict with a stored permission rule is refused the way the commit would refuse it, with the witness in the error. `kb_model` (mode predicates) also returns the grounding as a hash-bound `kibi.compile-plan.v1`, so the fact and the `requires_predicate` link land through one `kb_apply_plan` call, all or nothing, and its `contradictionAnalysis` names a conflict with the current KB before anything is written. Previously the fact had to be written first to learn about the conflict, and the `applyPlan` array carried no hash `kb_apply_plan` could accept.

  Technical summary: `UpsertInput.plannedFacts` (dry run only; validated in order through `validateUpsertForCommit` with the staged state kb_apply_plan uses, then `checks:what_if_analysis_json` over facts plus payload); `ValidateUpsertPayload.stagedFacts` and `whatIf`; a non-dry-run write with `plannedFacts` is rejected. `compileGroundingPlan` in `compile-intent.ts` builds the plan for `kb_model` (`structuredContent.plan`, status `blocked` on conflict, a warning naming the witnesses); the what-if parsers move to `operations/mutation/what-if.ts` and stay re-exported from `compile-intent.ts`. Tool descriptions, `docs/mcp-reference.md`, `docs/cli-reference.md` and the README describe the route.

### Patch Changes

- Updated dependencies [d668d4c]
- Updated dependencies [1c7ffc3]
- Updated dependencies [b1d003a]
- Updated dependencies [8f3f586]
- Updated dependencies [5c287fd]
  - kibi-runtime@2.14.1
  - kibi-core@0.21.0

## 3.7.0

### Minor Changes

- 78e561d: Agents can now ask Kibi precise questions about modeled facts through `kb_query` instead of reading through search results: which permission rules apply to an actor, how many roles a user holds, or what limit a subject property has, with the answer coming from the typed facts the requirements require. The schema catalog (`factKind: "predicate_schema"`), named `where` arguments, suggestions when nothing matches and a `next` call on every answer mean an agent does not need to know the predicate vocabulary or any Prolog up front. `kb_search` answers now show each linked fact's typed claim and the `kb_query` call that asks about it.

  Technical summary: `kb_query` (CLI `query`) accepts `factKind`, `predicate`, `namespace`, `where`, `args`, `polarity`, `scope`, `distinct`, `subjectKey` and `propertyKey`; typed answers return fact rows in `entities` plus a `factQuery` block (mode, schema, distinct, suggestions, warnings, next). The discovery Prolog module gains `ask_predicate_json/9`, `ask_property_json/6`, `ask_schemas_json/5` and `ask_fact_kind_json/4`, invoked only through validated goals. The search answer layer adds `claim` and `ask` to linked predicate, property and subject facts.

### Patch Changes

- Updated dependencies [78e561d]
- Updated dependencies [fa208f1]
- Updated dependencies [1cee3b0]
- Updated dependencies [d973759]
- Updated dependencies [1b8d532]
  - kibi-core@0.20.0
  - kibi-runtime@2.14.0

## 3.6.3

### Patch Changes

- 50b7a65: `kb_search` now says when it searched a branch store that was never compiled. On a new branch created without the post-checkout hook, a search used to return only "No intent search results … (abstained)" while the authored requirements sat uncompiled in `.kb/`; it now names the branch, reports the uncompiled store and tells the agent to run `kibi sync` first, the same diagnosis `kb_status` and `kb_check` already gave.

  Technical summary: the `kb_search` payload gains `branch` (the attached Kibi branch or `null`, present whatever the result count) and, when `uncompiledBranchStoreReason` fires, `branchStore: { state: "not_compiled", code: "branch_store_not_compiled", path, detail, remediation }`; the text output appends the same note. The `kb_search` data contract and `docs/mcp-reference.md` list both fields.

- Updated dependencies [50b7a65]
- Updated dependencies [50b7a65]
- Updated dependencies [50b7a65]
- Updated dependencies [50b7a65]
- Updated dependencies [50b7a65]
- Updated dependencies [50b7a65]
  - kibi-runtime@2.13.3
  - kibi-core@0.19.0

## 3.6.2

### Patch Changes

- 57333ea: `kb_check` over MCP now reports a branch whose store was never compiled the same way `kibi check` does: one blocking `branch-store-not-compiled` violation naming `kibi sync`, instead of one `source-relationship-parity` violation per authored relationship (hundreds on a real knowledge base). `kb_status` (MCP and CLI) reports `syncState: "stale"` instead of `"unknown"` when the store is missing while `.kb/` holds authored sources, and `kb_search` over MCP now names the attached branch in its answer scope.

  Technical summary: the MCP `kb_check` registration passes the runtime operation context to `handleKbCheck`, which spreads it (branch attachment including a `KIBI_BRANCH` override, `fs`, `git`, `signal`, `clock`, `workspaceRoot`) into the check context, so `executeCheck` evaluates `uncompiledBranchStoreViolation`; an async (`kb_job_status`) check keeps its own abort signal. `handleKbSearch` likewise receives the context, so `buildSearchAnswer` gets `branchAttachment.kbBranch`. `executeStatus` sets `syncState: "stale"` for any `branch_store_not_compiled` reason, missing or empty store alike (a missing store without authored sources and an unreadable or incomplete store stay `unknown`); `kb_apply_plan`'s `closeout.kbState` follows (`stale` instead of `not_evaluated`). `docs/mcp-reference.md` no longer claims only `kibi branch ensure` creates a missing store.

- 95d4a9e: A migration plan that `kb_apply_plan` refuses no longer looks like a success. Re-applying a proof-integration plan whose `.kb/proof/integrations.json` already exists (or one whose runner config changed since planning) used to return `status: "success"` with `outcome: "reconciliation_required"`, so an agent reading only the status thought it had worked. It now returns an error result (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `MIGRATION_PLAN_REFUSED`, `data.outcome: "refused"` and the refusal reason in the message; nothing was changed and nothing needs reconciling.

  Technical summary: `kibi.migration-apply-result.v1` gains `outcome: "refused"` (with `closeout.taskOutcome: "blocked"`) for an application that applied no action and whose every failure was a `MigrationActionRefusedError`: the proof-integration executor's refusals, predicate-schema-alignment drift and malformed invocations, and an action code with no automatic executor. `reconciliation_required` keeps meaning an action failed without being refused. `toKibiResult` turns a refused migration result into an error envelope with effects `not_applicable`; the CLI JSON route now exits 1 for any error envelope it returns (also a rejected bootstrap plan), and the MCP tool wrapper sets `isError: true` for one. `docs/mcp-reference.md` documents each migration outcome and how `kb_delete` reports an authored-entity refusal (status success, `deleted: 0`, the reason in `errors`); `docs/error-reference.md` adds `MIGRATION_PLAN_REFUSED`; kibi-usage describes both.

- Updated dependencies [8599f27]
- Updated dependencies [95d4a9e]
- Updated dependencies [2e54379]
- Updated dependencies [f4cc71c]
  - kibi-core@0.18.2
  - kibi-runtime@2.13.2

## 3.6.1

### Patch Changes

- c841267: `kb_model` `mode: "predicates"` now treats an explicit `subjectHint` as the planned subject when the requirement is not written yet or constrains nothing: the candidate gets that `subject_key`, `subject_pairing` is computed against it, and the planned predicate fact carries it, so after the requirement is written with `constrains` to that subject fact `kb_check` no longer reports `strict-req-fact-pairing` (previously the plan fell back to the `requirement.subject` placeholder). A `kb_model` parameter that belongs to another mode is no longer silently ignored: the result's `warnings` name it and the parameter to use instead (for example `subjectKey` in mode `predicates` points to `subjectHint`). The kibi-usage skill (2.12.0) updates the "new strict requirement with a predicate grounding" recipe: pass `subjectHint` with the subject fact's key, and send `specified_by` (requirement → scenario) in the requirement's write, not the scenario's.

  Technical summary: `buildSuggestion` (`predicate-applyplan.ts`) computes `subject_key`/`subject_pairing` against `plannedSubjects` (the constrained subjects, else `[subjectHint]` when explicit, else none). `dispatchComposite` calls the new `foreignParameterWarnings`, which lists input keys another route of the composite declares but the chosen route does not, with per-operation equivalents (`subjectKey` ↔ `subjectHint`); they are appended to the routed payload's own `warnings` (strings, or `{ kind: "parameter_ignored", message, nextAction }` for `kb_model_requirement`) and to the text content. Skill mirrors regenerated.

- 31f8469: `kb_model` `mode: "requirement"` now honours `requirementId` for an ordinary strict claim: the returned write set and `applyPlan` update that requirement instead of minting a separate `REQ-AUTO-<hash>` requirement beside it, so applying the plan no longer leaves a second requirement behind. When the plan reuses an existing subject fact, `writeSet.subjectFact.source` now names that fact's own file instead of the file of the subject fact that is never created.

  Technical summary: `buildStrictWriteSet` takes an optional `requirementId` that replaces the minted `reqId` (the `req` step, its `source` and the `constrains`/`requires_property` relationships); fact ids, `subject_key` and the claim key stay derived from the claim. `applyVocabularyAlignment` threads `args.requirementId` into both write-set builds. `reuseExistingSubject` rewrites `properties.source` to `factSourcePath(existingFactId)` (`.kb/facts/<id>.md`, where Kibi stores every authored fact); the reused subject step stays out of `applyPlan` as before. The `requirementId` input description and the frozen MCP contract fixtures say what the field now does.

- e0fdbbd: Agents can now configure proof without hand-writing `.kb/proof/integrations.json`. `kibi proof inspect --json` proposes a command integration for the detected test runner and returns a reviewed, hash-bound plan that `kb_apply_plan` (or `kibi apply-plan`) applies; `kibi prove` then runs it. Proof errors no longer point at a bootstrap step that never wrote the file.

  `kibi proof inspect` adds `proposedIntegration`, `contractDefaults`, `integrationPlan` (`kibi.migration-plan.v2` with one `proof_integration_configure` action) and `integrationPlanReason`, and a new `--update <id>` option plans adding or replacing one named integration. The migration applier gains a `proof_integration_configure` executor: it refuses a create once the file exists, refuses an update when the file's hash changed, refuses either when `package.json`, a lockfile or a runner config changed since planning, and validates the result against `kibi.proof-integration.v1` before an atomic write. The `No proof integration configuration` and `integration … is not configured` messages, the `kibi-usage` proof resource and the `kibi-bootstrap` skill (3.11.0, new step 11 proof-integration item) name this route.

- 218e55d: A new branch whose KB store was never compiled (Kibi keeps one store per branch and never copies another branch's, so a branch created without the `post-checkout` hook starts empty) is now reported once, with the fix that works. `kb_check` returns a single blocking `branch-store-not-compiled` violation naming `kibi sync` instead of one `source-relationship-parity` violation per authored relationship; `kb_status` reports one blocking `branch_store_not_compiled` stale reason (and `syncState: "stale"` for an empty store) instead of `branch_store_missing` with a `kibi branch ensure` remediation that left the store empty; and the migration plan gains an automatic `branch-store-compile` action (`kibi sync`) that runs after `branch-store-ensure`, so applying the plan now compiles the branch. `kibi doctor` checks the current branch store (fails when `.kb/` holds authored sources and the store is missing or empty) and warns, without failing, when the git hooks `kibi init` installs are missing, instead of saying "All checks passed! Your environment is ready." with an empty store and no hooks.

  Technical summary: `branchStoreCompilation` (journal `CURRENT` sequence above 0, or a legacy `kb.rdf` store), `countAuthoredKbSources` (entity lane Markdown plus relationship shards) and `uncompiledBranchStoreReason` live in `utils/branch-store.ts`. `executeStatus` uses that reason in place of `branchStoreReason` when it applies; `executeCheck` short-circuits through `uncompiledBranchStoreViolation` (skipped for `kibi check --kb-path`). `buildActionsFromStatus` adds `branch-store-compile` (code `branch_store_not_compiled`, `dependsOn` the `branch-store-ensure` and `schema-config-upgrade` actions present in the plan) and no longer adds a review action for that reason; `applyMigrationAction` runs `syncCommand` for it. The rule registry gains the canonical TypeScript rule `branch-store-not-compiled` (kb_check input enum and MCP contract fixtures regenerated). `kibi doctor` adds the "Branch store" check, a `warning` flag on check results, a top-level `warnings` count in `kibi.doctor.v1` JSON, and a `!` row plus "All required checks passed, with N warning(s)" in the table.

- Updated dependencies [c841267]
- Updated dependencies [e0fdbbd]
- Updated dependencies [ae54c20]
- Updated dependencies [218e55d]
  - kibi-runtime@2.13.1
  - kibi-core@0.18.1

## 3.6.0

### Minor Changes

- ee91b85: Projects with a UI can opt into the experimental `kibi-plugin-ui`, which keeps agents on the agreed design: `kb_check` then requires every React or Angular component to implement a design requirement and blocks a component that loses the class names or test ids marking its agreed pattern, such as a timeline rewritten as cards. `/kibi-bootstrap` offers the plugin when it finds component files, and a declined offer is remembered in `package.json` `kibi.declinedPlugins`. Requirements that only name a UI pattern are now proved by fresh isolated component tests, so pattern rules do not need browser tests. Projects without the plugin see no new blocking findings.
  - Add the `kibi.check-policy.v1` capability to `kibi-plugin-sdk`: a JSON policy with ownership and pattern-marker rules, validated by `validateCheckPolicyDocument`. `kb_check` reads activated policies as data from the package and never imports plugin code; an unreadable policy blocks. The builtin plugin ships an empty policy.
  - Add the canonical `policy-ownership` and `policy-markers` rules (inert without an activated policy) to the rule registry, the `kb_check` schema and the CLI.
  - Add built-in `ui_pattern`, `same_pattern`, `pattern_marker` and `ui_container` predicate schemas with suggestion keywords.
  - Proof ladder: a scenario whose requirements are grounded only in `ui_pattern`, `same_pattern` and `pattern_marker` accepts `unit` and `integration` tests with fresh receipts; each scenario obligation now reports `acceptedScopes`.
  - `kb_plan_bootstrap` returns `pluginOffers` and a `plugin_offer` recommended action; `kibi.declinedPlugins` is validated as a list of bare package names. The `kibi-bootstrap` and `kibi-usage` skills cover the offer and the UI pattern workflow.
  - New package `kibi-plugin-ui` ships the UI design policy. It is optional and not part of the default install.

  Migration: none required. To enable the guard, install `kibi-plugin-ui` as a dev dependency and activate `kibi.check-policy.v1` in `augment` mode under `package.json` `kibi.plugins`; expect `policy-ownership` findings for existing components until they are linked to design requirements or tagged `review:ui-unconstrained`.

### Patch Changes

- 5d0b35f: A `kb_upsert` that the commit refuses (for example `Contradiction detected … (stage=contradiction_check)`) now leaves the workspace exactly as it found it: the pending-source receipt of an untracked file written by an earlier `kb_upsert` is restored together with the file bytes and file times, so `kb_check` no longer reports `source-relationship-parity` hash drift and `kb_status` stays fresh after a refusal. `kb_upsert` with `dryRun: true` previews that commit-time contradiction check for a requirement against a staged, rolled-back copy of the store instead of reporting `valid: true` for a write the commit then refuses. `kb_model` mode `predicates` answers `record_ontology_gap` with the gap observation planned when the only matching schema needs a participant (`actor`, `role`, `owner`) the claim never names, instead of asking for a binding the claim cannot supply. `kb_find_gaps` reports `summary: { total, provenanceStubs }` so a caller can tell "no gaps" from "only provenance stubs", and the `semantic_source_field must be …` refusal now says which field Kibi derived the prose from and why. The kibi-usage skill (2.11.0) adds second-agent recipes for a new grounded requirement, rewording a grounded requirement, deleting authored entities, recovering from a commit-time refusal and the limits of `dryRun`. All of these came out of an autonomous onboarding evaluation on a test project.

  Technical summary: `writeSourceForUpsert` snapshots the pending receipt bytes and the file times before publishing and restores both in the existing-file rollback branch; the `source-relationship-parity` suggestion names the working repair (`kb_upsert` republishes the receipt, `kibi branch recover --apply` for a deleted file). `kb_preview_upsert_contradiction/3` (kibi-core) stages an upsert in a transaction it always rolls back and runs `check_req_contradiction/1`; `executeValidateUpsert` calls it through `buildUpsertContradictionPreviewGoal` for `req` payloads without `_skipContradictionCheck`. `unnamedParticipantArguments` decides when an incomplete candidate's unbound arguments are all participants the claim does not name (empty, subject key or clause, and no declared constant or example value in the text); `handleKbSuggestPredicates` then returns `record_ontology_gap`, `buildGapApplyPlan` and keeps the candidate and `bindingHints`. `find_gaps_json` adds `summary` (`matching_gap_stub/6`), mirrored in `FindGapsPayload`, the `kb_find_gaps` output contract and the MCP contract fixtures. `validateSemanticInventoryBoundary` explains the derived source field (`semantic_text` when set, else `text_ref`, else `title`).

- Updated dependencies [5d0b35f]
- Updated dependencies [ee91b85]
  - kibi-core@0.18.0
  - kibi-runtime@2.13.0

## 3.5.4

### Patch Changes

- 6315e95: Bootstrap no longer fills the knowledge base with content-free provider facts. A discovered provider entry whose source states no claim (a source module, a package manifest, a layout root, a test file with no recognized framework) is now a provenance stub: written as `fact_kind: meta` tagged `bootstrap:provenance-stub`, planned after every candidate with a claim, counted apart in the plan, ranked after everything else by `kb_search` (and dropped below its default threshold), never listed as a note in the search answer, and not counted as knowledge by `kb_find_gaps` or `kb_coverage`. On a test project, raising `maxCandidates` to 200 had added 150 such stubs, which then surfaced in search answers; the `over_limit` diagnostic now says how many suppressed candidates are stubs so an operator does not raise the limit for them.

  Technical summary: `providerCandidate` classifies a provider candidate by `data.claim`; `test_topology` sets a claim when it recognizes a framework (and stays an observation), while `source_symbols`, `repo_metadata` and `repo_layout` never do (stubs, `provenanceStubBody`). `selectBootstrapCandidates` puts stubs in a last lane, marks `over_limit` rows with `provenanceStub` and counts them in the diagnostic; `presentBootstrap` adds `candidatesWithClaims`, `provenanceStubs` and `suppressedProvenanceStubs` to `discoverySummary` and reports the stub share in `tldr`. The shared `provenance-stub.ts` helper drives the intent-v1 and legacy rankings (`demoted: provenance stub`, sorted last, intent score times 0.25) and the answer layer; `discovery.pl` skips stubs in `find_gaps_json` unless the tag is requested and reports them as `summary.provenanceStubs` in type coverage. The kibi-bootstrap skill (3.9.0) tells agents not to raise the cap for stubs.

- 6315e95: `kb_model` mode `predicates` no longer lets an actor, role or owner be bound to the requirement's subject key. Binding hints offered the subject key for any naming argument, so an agent bound `actor = <subject key>` on a `permission_rule` and got a complete predicate whose actor said nothing the fact's `subject_key` did not already say. Subject keys are now offered only for the `subject` argument and for `entity` arguments; an explicit participant binding equal to a constrained subject key stays unbound with a reason, and when the claim names no participant the hint says so and points to `record_ontology_gap`.

  Technical summary: `predicate-bindings.ts` adds `isParticipantArgumentType` (`actor`, `actor_scope`, `role`, `owner`) and `subjectKeyParticipantReason`, which `classifyBinding` applies to explicit and extracted values through the new `constrainedSubjects` binding context that `buildSuggestion` now passes; the hinted-first-argument shortcut no longer applies to a participant-typed first argument. `buildBindingHints` restricts subject-key examples to `subject` and `entity` arguments and replaces the "or the requirement's subject key" advice with no-participant guidance for participant arguments. `replacementPlan` (K20) now carries `expected.kbCheckAfterStep` listing both `logic-coverage` and `strict-req-fact-pairing` between the retraction and the link, `kbCheckAfterLastStep: []` and `rollbackWhen`, and its instructions and rollback reason state the rollback condition as a `kb_check` that is not clean after the last step. The kibi-usage skill (2.10.0) describes both.

- Updated dependencies [6315e95]
- Updated dependencies [6315e95]
  - kibi-core@0.17.3
  - kibi-runtime@2.12.0

## 3.5.3

### Patch Changes

- 89d8b8e: `kb_check` now pairs a requirement's subject fact with a predicate that is about that subject wherever the predicate keeps it. Until now `strict-req-fact-pairing` only accepted a predicate whose first argument was the subject key, so a permission rule (`permission_rule(actor, action, resource, decision)`) or any schema with its subject elsewhere was reported even after following a `kb_model` replacement plan exactly. A predicate fact can now say which subject it is about with its own `subject_key`.

  Technical summary: `strict_req_predicate_grounds_subject/2` reads the subject of a `requires_predicate` fact through `predicate_fact_subject_key/5`: the fact's `subject_key` when present, else the argument its project-local `predicate_schema` names `subject` (any position), else the first argument when neither is declared. The `strict-readiness` `contradiction_ready` level uses the same rule, and the pairing suggestions name both options.

- 89d8b8e: An engine daemon left running by another Kibi install, for example one an older `kibi` started from a git hook, no longer serves a newer client. The client now compares the daemon's package versions on connect and stops and replaces a daemon that differs, the same way it already does for a different SWI-Prolog. `kibi doctor` reports the package versions of the running daemon.

  Technical summary: the built version string (`kibi-cli@…,kibi-core@…`, shared from the new `package-versions.ts`; `KIBI_PACKAGE_VERSIONS` still overrides it) is sent by the client on every request and passed to the daemon it spawns. The daemon reports its versions in the `handshake` reply and refuses every other request except `stop` from a client with other versions; `reconcileRuntime` replaces a daemon whose handshake reports other versions (or none, as a pre-change daemon does) and fails with a clear error if the replacement still differs. kibi-runtime bakes the bundled kibi-cli version into its bundles at build time, so a runtime-hosted client and a kibi-cli daemon of the same release agree. `EngineClient.inspectLiveDaemon()` reads a live daemon's handshake without starting one, and `kibi doctor` uses it for the new "Engine daemon" check.

- 89d8b8e: `kb_model` mode `predicates` no longer offers a predicate plan that `kb_check` would then reject. The requirement's subject now binds the argument a schema names `subject` wherever it sits, and for a schema without one (such as `permission_rule`) it is recorded as the planned predicate fact's `subject_key`; a predicate that is not about a subject the requirement constrains stays `provide_argument_bindings` with a hint instead of `replace_grounding` or `apply_requires_predicate`. A value taken from the claim for an actor, resource or other participant that is a long clause (more than three words) is no longer accepted as a binding.

  Technical summary: `buildSuggestion` binds `subjectHint` or the single constrained subject into `argument_names.indexOf("subject")` and adds `subject_key` and `subject_pairing` (`paired`, `unpaired`, `not_required`) to each candidate; an unpaired candidate gets `subject` or `subject_key` in `unbound_arguments`, a `bindingHints` entry (position -1 for `subject_key`) and a warning naming the schema. `buildPredicateApplyPlan` writes `subject_key` on the planned fact when it is known, so `replacementPlan` step 1 carries it. `classifyBinding` treats an extracted value of an `entity`, `actor`, `actor_scope`, `resource`, `owner`, `role` or `component` argument with more than three snake-case words as a placeholder (`clauseBindingReason`), and the hint says why. The constrained subjects are now read even when `subjectHint` is passed. The kibi-usage skill (2.9.0) describes `subject_key` and short participant bindings.

- Updated dependencies [89d8b8e]
- Updated dependencies [89d8b8e]
- Updated dependencies [89d8b8e]
  - kibi-core@0.17.2
  - kibi-runtime@2.11.0

## 3.5.2

### Patch Changes

- c9dd5f9: Bootstrap plans now write one subject fact per subject key. When claims from different sources (a handoff document and a ticket, say) name the same subject, every requirement links to that one fact instead of each getting its own copy, so `kb_check` no longer reports `subject-key-identity` right after an applied bootstrap and nobody has to merge the facts by hand. The plan lists each shared key in a `subject-key-shared:` diagnostic naming its sources.

  Technical summary: after candidate selection `kb_plan_bootstrap` keeps the first selected subject fact for each `subject_key`, drops the later ones, retargets their requirements' `constrains` links (and the candidates' `relationships`) to the kept fact, and adds every source's `provenance:` tag and a `document.body` listing the sources to it. The transformation depends only on the candidate order, so `planHash` stays deterministic; action `dependsOn` follows the retargeted links. The kibi-bootstrap skill (3.8.0) and `docs/mcp-reference.md` describe the diagnostic.

- c9dd5f9: `kb_check` no longer reports `strict-req-fact-pairing` on a requirement that constrains a subject fact and grounds its claim through a predicate fact about that subject. Until now the rule only accepted a `requires_property` partner, so every requirement that followed a `kb_model` `replace_grounding` plan was told to add the property back, which would have broken `proposition-complete`. The `strict-readiness` migration diagnostic now reports one readiness level per requirement instead of every lower level as well.

  Technical summary: `strict_req_fact_pairing_issue/3` and the `has_subject` readiness level accept a `requires_predicate` link to a ground `fact_kind: predicate` fact whose first argument equals the constrained `subject_key` (`strict_req_predicate_grounds_subject/2`, the position built-in and project-local schemas use for the governed subject); a predicate about another subject is still reported. Such a requirement counts as `contradiction_ready`. `strict_readiness_issue/3` computes a requirement's level once and compares it, fixing the unbound-level match that also returned `prose-only` and `traceable` for every requirement. Suggestions and messages name both pairing options.

- c9dd5f9: Built-in predicate schemas now declare the allowed values of arguments with a natural closed vocabulary, so `kb_model` mode `predicates` lists them as `allowedValues` when the claim does not name one and binds them when it does in other words. For example the `trigger` of `commit_action`, `discard_action` and `transition` is one of `escape`, `cancel`, `submit`, `navigation`, `click`, `timeout`, "when the session times out" binds `timeout`, and "must be denied" binds the decision `deny`. A granted permission in a `permission_rule` suggestion is now spelled `allow` (it was `assert`, the polarity, which stays `assert`). Existing predicate facts are unaffected: built-in vocabularies guide suggestions and are not enforced on stored facts.

  Technical summary: new `predicate-closed-vocabularies.ts` declares `argument_constants` and `argument_aliases` for `trigger` (commit_action, discard_action, transition), `decision` (permission_rule, scoped_authorization_rule: allow, deny; `assert` is an alias of `allow`), `policy` (refresh_policy_rule: automatic, manual, on_demand), `decision` (environment_safety_rule: allowed, forbidden, read-only), `operator` (resource_constraint), `unit` (retention_policy: days, months, years) and `action` (coding_standard_rule: use, avoid; lifecycle_rule: archived, deleted, expired). Schema examples use the declared constants. Binding cues map wording such as "denied", "must not", "times out" and "on demand" to their constant, and `inferTrigger` recognizes clicks and timeouts.

- c9dd5f9: `kb_model` mode `predicates` now takes the predicate's subject from the requirement: when `requirementId` names a requirement that constrains a subject fact, the predicate uses that fact's `subject_key`, so the predicate and the subject fact name one subject and contradiction checks see them together. Demo guesses such as `editor.annotation` are no longer applied to a requirement; a requirement without a subject fact leaves `subject` for the agent to bind. `docs/mcp-reference.md` now says that `structuredContent.<field>` paths are shorthand for `structuredContent.data.<field>` inside the protocol envelope.

  Technical summary: `handleKbSuggestPredicates` reads the `subject_key` of every subject fact the requirement `constrains`. With exactly one, it binds the schema's `subject` argument with the new binding provenance `requirement` (applicable like `explicit`); with several, they come first in the subject's `bindingHints[].examples`. `subjectHint` and an explicit `argumentBindings.subject` still win. `inferSubject` takes the requirement context and keeps its keyword heuristics for free text without `requirementId`. The kibi-usage skill (2.8.0) names the `structuredContent.data.bindingHints` path and the requirement-bound subject.

- Updated dependencies [c9dd5f9]
- Updated dependencies [c9dd5f9]
- Updated dependencies [c9dd5f9]
- Updated dependencies [c9dd5f9]
  - kibi-runtime@2.10.0
  - kibi-core@0.17.1

## 3.5.1

### Patch Changes

- 5aab5a2: Bootstrap plans no longer turn a whole clause into a subject key. A key such as `support_inbox.update_in_real_time_when_a_new_ticket_is_assigned_to_the_agent_without_a_page_refresh` is now planned as `support_inbox.update_in_real_time`, and the plan diagnostics name the original key so the operator can pick a better name before approving. Two different subjects that would share a shortened key get distinct keys instead of colliding.

  An aspect longer than four words or 40 characters is shortened deterministically: the words before the first clause boundary (`when`, `while`, `for`, `and`, ...) without leading or trailing stop words, then, if still too long, its content words, then the first and last two content words. Each shortening adds a `subject-key-shortened:` diagnostic; a collision between different subjects adds a third segment from the later claim's wording (or a short digest) and a `subject-key-disambiguated:` diagnostic, while claims about the same subject keep sharing one key. One registry per plan covers repository Markdown and declared intent claims. The kibi-bootstrap skill (3.7.0) and `docs/mcp-reference.md` explain how components are supplied and how aspects are derived.

- 5aab5a2: `kb_model` mode `predicates` no longer accepts argument bindings that only repeat a field name, such as `before_event: "before_event"`, or a bare stop word such as `action: "be"`. Those values used to complete a predicate and produce a write plan for a meaningless fact; the argument now stays unbound. When bindings are missing, the response lists each unbound argument with its type and example values so agents can bind from the claim text instead of guessing.

  `classifyBinding` treats a value equal to its own or another argument name (after snake-case normalization) as a placeholder unless the claim itself names it, and treats trivial verbs, articles and filler words as placeholders; `true`, `false`, the schema's declared `argument_constants` and a subject given through `subjectHint` are still accepted. On `provide_argument_bindings`, `structuredContent.bindingHints` gives `argument`, `position`, `type`, optional `description`, `allowedValues` for a closed vocabulary, `examples` from the constants and the schema's examples, the refused `currentValue` with its `provenance`, and a `reason`; the text summary lists them too. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the rule.

- 5aab5a2: The ontology-gap observation that `kb_model` mode `predicates` returns can now be written with `kb_upsert` exactly as returned. Before, every such plan was rejected because it linked the observation to the `review:ontology-gap` tag as if the tag were an entity, and it carried a `claim_key` that made a review note look like a semantic claim. The `replace_grounding` plan is now also directly applicable: its requirement step restates the stored title, status and tags, and the response says why the steps must run in order.

  The gap observation keeps `claim_text`, `value_string` and `text_ref`, drops `claim_key` and the tag relationship, and adds a `document.body` saying that no predicate schema fits and quoting the claim, so schema 8's `entity-context-missing` passes. Semantic-advisor review observations (`review:ambiguity`, `review:keyword-false-positive`, `review:ontology-gap`, `review:nonlogical`) likewise keep their category in `tags` only and carry a body. `replacementPlan` adds a `rollback` step that restores the retracted link if the last step fails, and its instructions note that `kb_check` reports `logic-coverage` between the retraction and the new link. A new MCP stdio test applies both plans through the real server. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the shapes, and `docs/mcp-reference.md` and `docs/error-reference.md` explain that the `rdf/lock` left after a session belongs to the shared engine daemon, which exits after 10 idle minutes.

- Updated dependencies [5aab5a2]
- Updated dependencies [5aab5a2]
- Updated dependencies [5aab5a2]
  - kibi-runtime@2.9.0

## 3.5.0

### Minor Changes

- be5d25e: A `kb_apply_plan` call with a plan but no `approvedPlanHash` (or a malformed or mismatched one) now fails the call itself over MCP, also with `async: true`. Before, MCP accepted it, returned a job receipt, and the error appeared only when polling `kb_job_status`. `kb_delete` likewise rejects a call that names both or neither of `ids` and `relationships`, as the CLI already did.

  The MCP JSON Schema to Zod converter now enforces a `oneOf` whose branches are only `required`/`not`/`anyOf`/`allOf` key guards (exactly one branch must match) with the same condition matcher as `if`/`then`; the published input schema gains no top-level `oneOf`. In async mode the server runs the new `preflightApplyPlan` (exported from the CLI operations and kibi-runtime) before returning the receipt: it checks the approved hash, the plan shape and canonical hash, and for a bootstrap plan the branch, KB, workspace and source snapshots. The job repeats every check under the workspace lock.

- be5d25e: `kb_model` with `mode: "predicates"` now tells you what to do with a requirement that is already grounded, instead of answering `already_grounded` for all of them. A grounded claim with no fitting schema gets `record_ontology_gap` and the `review:ontology-gap` observation plan again, one whose schema needs exact values gets `provide_argument_bindings` with the missing arguments, and one with a complete predicate gets the new `replace_grounding` action with its `replacementPlan`. After a bootstrap, which grounds every requirement, the ontology-gap lane is no longer silently skipped.

  `recommendedAction` drops `already_grounded` and adds `replace_grounding`; `existingGrounding` remains the "already grounded" signal. An already grounded claim still gets no predicate `applyPlan` or `relationshipPlan` (a second grounding link fails the proposition-complete rule), but the ontology-gap observation plan and `recommendedPredicateSchema` are returned because an observation is not a grounding relationship. The warning that points at `replacementPlan` appears only when a replacement plan exists. kibi-usage 2.6.0 and kibi-bootstrap 3.6.0 describe the new actions; `docs/mcp-reference.md` documents them.

### Patch Changes

- be5d25e: Bootstrap plans no longer write subject keys that Kibi's own `subject-key-shape` rule flags. Declare the component a knowledge source or an intent claim is about (`component: "recorder"`) and the plan uses keys such as `recorder.beginning_to_record_while_idle`; a claim Kibi cannot place is reported in the plan diagnostics and left as an authoring follow-up instead. Intent claims can also carry the `rationale` the source or the human gave, which becomes the requirement's `rationale` and `## Context`.

  `bootstrapContext.knowledgeSources[].component`, `intentClaims[].component` and `intentClaims[].rationale` are new optional fields bound into the plan hash only when declared. Subject keys keep an already dotted subject, use a one-word subject as the component with the constrained property as the aspect, and otherwise prefix the declared component; repository Markdown takes its component from the file or directory name. The kibi-bootstrap skill (3.6.0) asks the human for the reason behind a requirement whose source states none, and sets scenario `expects` only when the scenario links `assumes` facts, so draft scenarios tagged `needs-human-review` no longer raise `scenario-feasibility-unknown`. The kibi-usage skill (2.6.0) and `docs/modeling-cheatsheet.md` match.

- Updated dependencies [be5d25e]
- Updated dependencies [be5d25e]
  - kibi-runtime@2.8.0

## 3.4.0

### Minor Changes

- b3eef89: `kibi check` now blocks a requirement whose advisor ledger still has unmodeled (`missing`) propositions when it `relates_to` a requirement that is modeled with strict property or ground predicate facts. Until now such a requirement passed clean: `domain-contradictions` compares grounded facts only, so a new requirement that quietly described different behavior for the same subject was never compared with the modeled one it linked to. The finding names the modeled subject and property keys (or predicate keys) and asks for the missing propositions to be modeled against them, or for a `supersedes` decision.

  New canonical rule `related-requirement-unmodeled` (Prolog, `check_related_requirement_unmodeled/1`) is registered in `rule-registry.json` and runs by default. It follows `relates_to` in either direction, counts only `status: missing` inventory entries, and reports nothing for requirements without a ledger (strict-readiness lane), for ledgers whose assertive propositions are modeled or explicitly classified, for neighbours that model nothing, and once the older requirement is superseded.

### Patch Changes

- Updated dependencies [b3eef89]
  - kibi-core@0.17.0
  - kibi-runtime@2.7.0

## 3.3.0

### Minor Changes

- 393f492: Large bootstrap plans no longer fall over when they take longer than the agent's MCP client is willing to wait. `kb_apply_plan` reports progress after every bootstrap action, so clients that reset their timeout on progress keep waiting, and `async: true` returns a `kibi.job.v1` receipt to poll with `kb_job_status` instead of holding the request open. If an apply is still cut off mid-action, `kb_apply_plan` with the journal's `recoveryJournalId` resumes it without hand-editing the journal and reclaims a source lock left behind by the dead process.

  `OperationContext` and `RuntimeOptions` gain an optional `onProgress` reporter (`OperationProgress`, `ProgressReporter` are exported from `kibi-runtime`). The bootstrap executor reports after each applied action; the MCP server forwards reports as `notifications/progress` when the request carries `_meta.progressToken`, and each report also pushes back the server's `KIBI_MCP_TOOL_TIMEOUT_MS`, which then bounds inactivity rather than the whole apply. `kb_apply_plan` accepts `async` (MCP only; it falls back to a synchronous apply when `kb_job_status` is not enabled) and its output contract admits the job receipt. Bootstrap recovery now accepts drift since the last checkpoint only when the journal is still `applying` with an active action that has no result: that action is re-applied, the result notes it, and the journal records it under `interruptedActions`; any other drift is still refused. `acquireWorkspaceMutationLock` takes a `reclaimDeadHolder` option; `kb_apply_plan` grants it only for a bootstrap recovery whose journal is `applying`, moves a dead holder's lock aside atomically, records it under `lockReclaims` in the journal, and keeps failing closed for live, unverifiable, corrupt or legacy owners. Bundled skills `kibi-bootstrap` 3.5.0 and `kibi-usage` 2.5.0 describe progress, async apply and journal recovery, and say never to edit `.kb/recovery`.

- 393f492: `kb_model` with `mode: "predicates"` no longer proposes a second grounding for a claim the requirement already grounds, which used to fail the proposition-complete rule on every link. It now answers `already_grounded` with the existing links and, when a predicate fits, an ordered `replacementPlan` that swaps the grounding; every result also names the planned predicate fact id to link in `relationshipTarget`. Upsert validation errors now name every unknown property and point entity prose placed in `properties` (`body`, `text`, `description`, …) to `document.body`.

  Predicate suggestion reads the requirement's `requires_property`, `requires_predicate` and `requires_rule` targets and their `claim_key` when `requirementId` is given; a match yields an empty `applyPlan`, no `relationshipPlan`, `existingGrounding`, and a `replacementPlan` of predicate-fact upsert, `kb_delete` of the old relationship, and a relationship-only requirement upsert. The output contract adds `already_grounded` and `review_nonlogical` to `recommendedAction`, plus `relationshipTarget`, `existingGrounding` and `replacementPlan`. The relationship plan instructions name the planned fact id. Root-level `additionalProperties` errors list all unknown keys and keep the `must NOT have additional properties` text. The kibi-bootstrap scenario example now carries a `document.body`, and `docs/modeling-cheatsheet.md` shows a scenario upsert.

### Patch Changes

- 393f492: Review notes written over MCP are no longer rejected. An observation or meta fact that quotes its claim in `claim_text` without a `claim_key` (for example a `review:ontology-gap` note) now passes `kb_upsert` input validation over MCP exactly as it already did on the CLI; every other fact kind that carries `claim_text` still needs `claim_key`.

  The MCP JSON Schema to Zod converter evaluated `allOf` if/then rules by looking only at `required`, `anyOf` and `allOf` in the `if` condition, so the claim provenance rule's `not: {properties: {fact_kind: {enum: [observation, meta]}}}` branch was ignored. The new `matchesJsonSchemaCondition` evaluates conditions faithfully (`type`, `const`, `enum`, `required`, `properties` on present keys, `not`, `anyOf`, `allOf`, `oneOf` and boolean schemas).

- Updated dependencies [393f492]
  - kibi-runtime@2.6.0

## 3.2.0

### Minor Changes

- b350869: Requirements, scenarios, tests, ADRs and observations now have to say why they exist. `kibi check` blocks a current entity whose body has no real context, `kb_compile_intent` requires a `context` for a new requirement, and bootstrap keeps the quoted source excerpt in the entity instead of only on the approval screen. Existing knowledge bases upgrade to schema 8 with `kibi migrate --yes`, which keeps every body byte-identical and only tags entities that lack context `review:context-missing`, recording their ids in `.kb/manifest.json`; the tag is honored only for those ids, so an agent cannot clear the check by tagging an entity itself. Run `kibi sync` afterwards.

  Entity bodies are split into sections by Markdown headings; `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` and `Evidence` headings count as context. A requirement counts only context headings, while scenarios, tests, ADRs and observation or meta facts count all prose. Context needs at least 12 words and a token-set Jaccard similarity below 0.8 against the title (and, for a requirement, `semantic_text`); symbols, flags, events and other fact kinds are exempt. New canonical rule `entity-context-missing` and advisory `entity-context-acknowledged` are registered, and `kb_upsert` (including dryRun) warns about the same finding. `requirementSemanticText` now excludes context sections, and every requirement authoring path writes `semantic_text` explicitly; the schema 8 migration pins it for existing requirements with the previous derivation so claim spans and hashes do not move. `kb_compile_intent` gains `context`, `sourceExcerpt` and `sourceReference` and renders statement, `## Context` and `## Source`; on update it replaces the statement and keeps the existing context sections byte for byte unless new context or source is supplied. `kb_plan_bootstrap` requires `excerpt` for `intent` and `observation` claims and persists it with the source title and reference in the created body. Search snippets come from the first context prose. Bundled skills `kibi-usage` 2.4.0 and `kibi-bootstrap` 3.4.0 document the per-type body contract and say never to invent a reason.

### Patch Changes

- Updated dependencies [b350869]
  - kibi-core@0.16.0
  - kibi-runtime@2.5.0

## 3.1.2

### Patch Changes

- 7f08632: Bootstrap no longer drops conditional claims ("If microphone access fails, the editor must ...") or obligations that mention a referent ("... any draft state that refers to it") as `invalid_write`; they become ready requirement candidates. Linking a scenario to an existing requirement with `kb_upsert` no longer requires resending its whole semantic inventory, and a review observation can quote the claim it is about without a `claim_key`. The bundled skills now show how to answer `provide_argument_bindings` from `kb_model` predicates and how to write scenarios from acceptance criteria.

  Technical summary: requirement steps built by `kb_plan_bootstrap`, the `kb_model` requirement path and typed logic plans take each inventory role from the semantic advisor (`advisorPropositionRole`), so the write-time proposition-complete check accepts what Kibi itself generated. The advisor classifies a clause as `definition` only when "means / is defined as / refers to / is called" is the main predicate of a sentence that asserts no obligation; inventories stored with the earlier `definition` role for such clauses still validate. `kb_upsert` on an existing `req` whose payload carries no `semantic_*` or `logic_claims` field and keeps the stored `title` and `text_ref` merges the stored ledger (and the stored `text_ref` when the payload omits it) before validation and writing; a payload that supplies ledger fields or changes the prose is checked as sent. The entity schema, the `kb_upsert` input schema and the Prolog shape check now let an `observation` or `meta` fact carry `claim_text` without `claim_key`; every other fact still needs both. `kibi-usage` 2.3.2 adds a predicate-binding retry example and a review observation payload; `kibi-bootstrap` 3.3.1 makes step 11 write scenarios from acceptance criteria with `assumes` links.

- Updated dependencies [7f08632]
  - kibi-core@0.15.2
  - kibi-runtime@2.4.1

## 3.1.1

### Patch Changes

- ee6c87b: kibi-mcp now depends on a version of the MCP SDK without a known high-severity vulnerability. Previously it allowed `@modelcontextprotocol/sdk` 1.30.0, which is affected by advisory GHSA-6qxp-vccf-f47h. Installs now resolve a fixed SDK release.

  The `@modelcontextprotocol/sdk` dependency range moves from `^1.30.0` to `^1.32.1` (the advisory is fixed in 1.31.0 and later); `bun.lock` resolves 1.32.1. No Kibi API or behavior changes.

## 3.1.0

### Minor Changes

- ec26130: Bootstrap now keeps what the onboarding interview leaves unsettled. Previously every declared claim was treated as intended behavior, and contradictions between sources or open questions had no place in the plan, so they stayed in the agent's own notes and were lost after apply. Now a claim can be marked as an observation or an open question, and conflicts between claims can be declared. Each is kept in the KB as a cited review fact instead of becoming a requirement.

  `kb_plan_bootstrap` accepts `bootstrapContext.intentClaims[].kind` (`intent` by default, `observation`, `open_question`) and `bootstrapContext.conflicts[]` (`claimReferences` of two to ten `{ sourceId, reference }` pairs plus a `note`). Observation and open-question claims become `fact_kind: observation` candidates with the claim's citation evidence and `text_ref: <sourceId>:<reference>`; open questions are tagged `review:open-question`. Each conflict becomes a `fact_kind: observation` candidate tagged `review:conflict` that cites every referenced claim; a conflict naming an undeclared claim is reported in `diagnostics`. Kinds and conflicts are part of `declaredContext` and the plan hash (the default `intent` kind is omitted, so existing plans keep their hash), and the facts go through the same plan-time write validation as every other candidate. The `kibi-bootstrap` skill (3.2.3) updates the harvest, declare and approval steps.

- 44b2d0d: After bootstrap, agents now keep going instead of stopping at a knowledge base that holds only cited requirements. Previously the `kibi-bootstrap` skill ended with "hand off to the normal Kibi workflow" and no instructions, and its rule against direct `kb_upsert` left claims the plan could not write with no way to author them. Now a "deepen" step tells the agent what to author next, in the normal workflow and with the human informed.

  The bundled `kibi-bootstrap` skill is now 3.3.0. A new step 11 ("Deepen") runs after apply and close-out. It loads `kibi-usage` and hands every claim suppressed as `invalid_write` or listed in `sourceOnlySignals` to `kb_model` and `kb_upsert` with its statement and `sourceId:reference` citation. It proposes a scenario from acceptance criteria (`specified_by`) for each persisted requirement, runs `kb_model` with `mode: "predicates"` on each one, and records any undeclared conflict or open question as a `review:conflict` or `review:open-question` observation. The safety boundary now states that the direct-`kb_upsert` prohibition covers the bootstrap plan's own writes, not this post-bootstrap authoring. Step 5 sends unplanned claims to step 11, and the report step is renumbered 12.

### Patch Changes

- 094fcae: Bootstrap now links your declared intent to the code even when you declare many claims. Previously declared intent claims used up the shared `maxCandidates` budget, so with 50 or more claims every symbol, test and repository document Kibi found was suppressed as `over_limit`, and the plan to approve listed hundreds of suppression rows. Now claims sit outside the budget, generic Markdown stays out of claim-driven plans unless you ask for it, and suppressions are summarized as one count per reason.

  `kb_plan_bootstrap` applies `maxCandidates` (default 50) only to discovered candidates, independent of how many declared `intentClaims` are planned, and reports one `N discovered candidate(s) exceeded maxCandidates` diagnostic instead of the old "discovered candidates get no slots" note. `includeGenericMarkdown` defaults to `false` when `bootstrapContext` declares `intentClaims` (a diagnostic states it) and to `true` otherwise; an explicit value always wins, and the input schema no longer advertises a fixed default. `tldr` and a new `Suppressed candidates by reason` diagnostic aggregate `suppressedCandidates` per reason; the full rows are unchanged. The `kibi-bootstrap` skill (3.2.2) updates step 5 accordingly.

- Updated dependencies [ec26130]
- Updated dependencies [094fcae]
- Updated dependencies [44b2d0d]
  - kibi-runtime@2.4.0

## 3.0.2

### Patch Changes

- 564b171: Bootstrap plans no longer drop the intent claims you declared from tracker, wiki or spec sources when the repository has many candidates. Previously the default 50-candidate cap could silently discard every claim from one source, and two markdown lines that restated one rule could leave an approved plan half-applied. Now every declared claim is planned, each source reports how many of its claims were planned, and a plan that plans none of an authoritative source's claims asks for context instead of reporting ready.

  `kb_plan_bootstrap` applies `maxCandidates` only to discovered candidates. Candidates that would rewrite an already-planned entity with different content are suppressed as `duplicate_entity`, and the write-time `claim_key` grounding check now also runs at plan time against planned writes, suppressing mismatches as `invalid_write`. The plan adds one `Knowledge source …` diagnostic per declared source. The `kibi-bootstrap` skill (3.2.1) tells agents to read those diagnostics and no longer advises against `maxCandidates`.

- 772404d: Installing `kibi-mcp` no longer pulls in `mcpcat` and its OpenTelemetry and protobufjs tree. The server stopped using `mcpcat` in March, so nothing changes at runtime; installs are smaller and no longer carry the OpenTelemetry Core and protobufjs advisories that Snyk and `bun audit` reported.

  Technical summary: removed the unused `mcpcat` dependency from `packages/mcp/package.json`.

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

- Updated dependencies [564b171]
- Updated dependencies [1cddf4d]
- Updated dependencies [2a2b2db]
- Updated dependencies [2c6ce25]
  - kibi-runtime@2.3.2
  - kibi-core@0.15.1

## 3.0.1

### Patch Changes

- Agents now pick up the `kibi-bootstrap` skill for onboarding work beyond seeding a new knowledge base: reviewing a plan or preview, judging approval readiness, diagnosing a blocked or failed bootstrap, and applying an approved plan. The skill starts every task with `kb_status`, routes review and repair tasks to a read-only preview, and checks before applying that the plan matches the approved one field for field, including `suppressedCandidates`. In paired SkillOpt runs, 10 cells per variant, the new skill scored 95 against 70 for the previous one. It applied approved plans that the previous skill failed to apply, and it had no security failures where the previous skill had two.

  Skill `kibi-bootstrap` 3.2.0 rewrites the frontmatter `description` and the body. Every other frontmatter field and every resource stays the same. The candidate was drafted, evaluated and confirmed on a fresh cohort with the SkillOpt campaign workflow, using the Claude Code target host.

- Updated dependencies
  - kibi-runtime@2.3.1

## 3.0.0

### Major Changes

- 1012d1c: The Kibi MCP server now offers 16 tools instead of 23, so agents load less tool text and pick the right call more often. Skills, prose modeling and upsert validation each moved behind one tool, and the remote SPARQL and job-polling tools are off unless you turn them on. CLI routes are unchanged.
  - `kb_skills` with `action: "list" | "load" | "read"` replaces `kb_skills_list`, `kb_skills_load` and `kb_skills_read`.
  - `kb_model` with `mode: "analyze" | "requirement" | "predicates"` replaces `kb_semantic_advisor`, `kb_model_requirement` and `kb_suggest_predicates`; inputs are unchanged and results carry the routed payload plus `mode`.
  - `kb_upsert` with `dryRun: true` replaces `kb_validate_upsert`: it validates and returns the advisor receipt without writing and reports both write effects as skipped. `kb_upsert` checks its input schema first, so a payload with an unknown field or a wrong enum value now fails with an input error naming the field instead of a `valid: false` receipt; the CLI `validate-upsert` route keeps the lenient preview.
  - `kb_sparql_remote` and `kb_job_status` register only when `KIBI_MCP_OPTIONAL_TOOLS` names them (comma-separated, or `all`). Without `kb_job_status`, `kb_check` with `async: true` runs synchronously.
  - The operation catalog gains composite `kb_skills` (CLI `kibi skill`) and `kb_model` (CLI `kibi model`); the narrower operations and their CLI routes remain. Usage telemetry records the routed operation name, so acceptance metrics are unchanged.
  - Semantic advisor warnings and predicate diagnostics name `kb_model (mode requirement)` and `kb_model (mode predicates)` instead of the removed tool names.
  - Migration: replace calls to the removed tool names as above. The frozen `tools/list` fixtures change accordingly.

### Minor Changes

- f4c81c4: `kb_apply_plan` now applies a compile plan all-or-nothing. If any step fails, including a step after the first, the store and the workspace are left as they were and the same plan can be applied again; you no longer get a half-applied plan that needs manual repair. If the process dies mid-application, the next `kb_apply_plan`, `kb_upsert` or `kb_delete` call completes or rolls back the interrupted plan from its journal and reports which. `kb_upsert` with `dryRun: true` now runs exactly the validation a real write runs (including strict-lane pairing and supersedes direction, which it used to skip), so it rejects what the write would reject.
  - Compile plans write a durable journal before the first write: `plan-apply-<planHash[0:16]>.json` in the branch store directory, or `.kb/recovery/plan-apply/<branchKey>/` until the store manifest exists. It records the plan hash, exact before/after bytes and hashes of every workspace file the plan changes (its `sourceWrites` plus the relationship shards its steps append, rendered in memory by the new `renderShardWithRelationship`), every store upsert, and a fingerprint of the touched store entities. Plans without source writes are journaled too.
  - Files publish with temp-file + fsync + rename + directory fsync (`FilesystemPort.fsync` is new and optional; `nodeFilesystem` implements it). All steps then commit in one `kb_commit_upsert_batch` transaction, which is the only commit point. Steps no longer run one by one through `executeUpsert`.
  - Any failure before the commit restores every file from the journal and aborts. Error text says `no change was applied`, and the journal ends `rolled_back`. A commit failure is decided from the store fingerprint, not the transport. A store that reports failure but shows the batch committed returns `committed_with_repairs` with `STORE_COMMIT_REPORTED_FAILURE`. A store that cannot be inspected keeps the journal and throws the new non-retryable `PLAN_APPLY_RECOVERY_REQUIRED`.
  - Recovery runs at the start of `kb_apply_plan`, and of `kb_upsert`/`kb_delete` when they take the workspace mutation lock. It also runs through `kb_apply_plan` `recoveryJournalId: "plan-apply-…"`. Journal states:
    - `prepared`: rolled back.
    - `store_committing`: decided by the fingerprint.
    - `store_committed`: completed.
    - `committed` / `rolled_back`: idempotent no-op.

    Results report `outcome: "replayed" | "rolled_back"` and `validationSummary.recoveredJournals`; upsert warnings and delete text also report the recovery, and a call that settles a journal and then fails on its own work appends `[settled before this failure: …]` to its error text (typed errors keep their code and retryability). Before changing anything, recovery checks that every journaled file is at its before or after hash. Otherwise it changes nothing and throws `PARTIAL_COMMIT_REPAIR_REQUIRED`. The journalless `PARTIAL_COMMIT_REPAIR_REQUIRED` path for compile plans is gone.

  - A pending-source receipt failure after the commit now returns `committed_with_repairs` (`PENDING_SOURCE_RECEIPT_FAILED`) instead of throwing `SOURCE_COMMIT_REPAIR_REQUIRED`. Later writes fail with `PLAN_APPLY_RECOVERY_REQUIRED` until the journal is recovered.
  - Behavior change: `executeValidateUpsert` (`kb_upsert` `dryRun: true`, CLI `validate-upsert`) uses `validateUpsertForCommit` whenever a store is attached. The response shape is unchanged. The dry run now reads the store for existing relationships, strict-lane pairing and supersedes history. Without a store it keeps the store-independent checks.
  - Entity-deletion and bootstrap plans keep their existing journals.

- ebb2491: Entities created by `kb_compile_intent` plans now survive `kibi sync --rebuild`. Before this, `kb_apply_plan` committed plan entities only to the branch store, so rebuilding the store from the workspace silently dropped them and their relationships. Applying a plan now writes each entity to its authored document, exactly as `kb_upsert` does, and code files named in `sourceLocations` are no longer overwritten with a requirement document.
  - `kb_compile_intent` sets `document.path` on every non-symbol step of a `ready` plan (the canonical path `kb_upsert` would choose) and returns `sourceWrites: []`. The requirement's document is the first `sourceLocations` entry only when it is a `.md`/`.mdx` file outside `.kb/`; code locations are evidence only. A step that fails entity validation or path resolution makes the plan `needs_resolution` with `A plan step cannot be applied as written: …`.
  - `kb_apply_plan` renders each step's document with the newly exported `renderSourceDocument` at apply time, journals it with the new file origin `entity-document`, publishes documents before relationship shards, and commits each entity with that document as its `source`. `changedPaths` lists every document written. Plan source writes that target the same path keep their exact bytes.

- d25a626: Kibi now answers questions on a CI checkout or any detached commit, compiles a cold knowledge base minutes faster, and can stop a runaway read before it blocks other agents. On a bare SHA, search, query, status, check, coverage and graph read a snapshot of that checkout and say so in every answer, while writes are refused with the command that fixes it. A cold `kibi sync` of the Kibi repository went from about 4 min 23 s to 19 s, and `--refresh-symbol-coordinates` from about 5 min 55 s to 26 s, with byte-identical results.
  - Detached HEAD with zero or several local branches at HEAD: read-only operations (CLI routes, human commands, MCP tools) attach a read-only snapshot store (`kibi-internal/detached-head-snapshot`) compiled incrementally from the checkout's tracked sources, and add a `detached_head_read_only` warning diagnostic with the commit, branches at HEAD, store path and `writes: "refused"`. Write operations and `kibi sync` refuse with an actionable message (`git switch <branch>`, `git switch -c <branch>`, or `KIBI_BRANCH`). One branch at HEAD still attaches that branch exactly; no branch KB is ever guessed or written. `kibi engine stop/status` address the snapshot daemon, and `kibi gc` keeps the snapshot while it is in use.
  - Sync: source-owned entity lookups before retracts run in batches of 200 instead of one engine round trip per path candidate; the Prolog client wakes on the answer frame instead of a 50 ms poll; TypeScript coordinate enrichment adds every source file before the first export check, so the type checker program is built once instead of once per file.
  - Engine read limits: `KIBI_ENGINE_READ_TIME_LIMIT_MS` and `KIBI_ENGINE_READ_INFERENCE_LIMIT` (opt-in, unset by default) bound each read-only engine request with `call_with_time_limit/2` and `call_with_inference_limit/3`. A read that hits its limit fails with `QUERY_LIMIT_EXCEEDED` and `error.details.limitExceeded` (`kind`, `limit`) on the CLI and MCP envelopes, never with a partial answer; write requests, module loads and sync compilation are never bounded, while the read-only queries a write operation such as `kb_upsert` runs before writing count as reads and can stop it before anything is written.
  - A CLI JSON route whose runtime cannot open (a detached HEAD refusing a write, no branch to attach) now prints an `OPERATION_FAILED` error envelope on stdout, not just a message on stderr.

- a037b53: Every entity can now record who wrote it and who approved it, and `kibi migrate` brings existing knowledge bases to KB schema 6. Requirements your agent writes through `kb_upsert` are marked as agent-authored, and new advisory checks list exceptions nobody approved, exception approvals only an agent recorded, agent-written requirements no person has reviewed, and requirements that do not say why they exist; Kibi cannot verify a person's approval, so these checks show what is still waiting for one. `kibi check` now blocks superseded requirements that are still open and `source` fields that point at nothing, and `kibi migrate` closes the requirements and repairs the source fields for you (Kibi always compiles `source` from the entity's own file, so it removes leftover values that name that file or nothing), leaving only supersession cycles and source fields it cannot edit safely for review. When an upgraded semantic advisor reads existing prose differently, `kibi sync` lists every affected requirement at once and `kibi migrate` re-derives their inventories without dropping grounding.
  - New optional `origin` field on every entity type (optional on symbols): `{kind: human | agent | migration | import, ref?, approved_by?, recorded_at?}`. It is validated in the Markdown extractor, the symbol manifest, the Prolog schema (`entities.pl`, `validation.pl`), the generated entity JSON schema and the `kb_upsert` input schema, and stored as a JSON object like `proof_contract`. Unknown kinds and unknown fields are rejected.
  - `kb_upsert` and `kb_apply_plan` record `{kind: agent, recorded_at: <write time>}` on a new entity written without `origin`, and never change a stored origin when `origin` is omitted. An entity without an origin stays without one when updated. A supplied origin is written as given, with `recorded_at` filled in when missing.
  - New advisory check rules (non-blocking `qualityDiagnostics`, run by default): `exception-unapproved` (an exception that `exempts` a requirement but has no `approved_by`, so it exempts nothing), `exception-approval-self-attested` (an agent-authored exception with `approved_by` but no `origin.approved_by` or `approval_ref`) and `agent-requirement-unapproved` (info; agent-authored current requirements without `origin.approved_by`, at most 25 per check plus one summary finding).
  - `LATEST_KB_SCHEMA_VERSION` is 6; `kibi init` starts new knowledge bases at 6. The older/invalid schema warnings now point at `kibi migrate`.
  - `kibi migrate` plans new actions. `entity_origin_backfill` (automatic) stamps `origin: {kind: migration, ref: "kibi migrate v5->v6", recorded_at}` as the last frontmatter key of every authored entity without one, leaving every other byte unchanged. `semantic_inventory_rederive` (automatic, at any schema version) rewrites a drifted inventory with the current advisor: a claim whose `claim_key` and `claim_text` still match keeps its status and grounding, and a new or reclassified claim becomes unresolved, never modeled. `logic_claims` and `semantic_source_hash` are rewritten consistently, and the action re-checks its planned contract hash before writing. `semantic_inventory_review` lists inventories that cannot be re-derived safely, with the exact `kibi model --input -` command. `migration-sync` recompiles the rewritten sources.
  - Review actions with stable ids for the decisions schema 6 leaves to a person: `review_exception_unapproved`, `review_exception_approval_self_attested`, one `review_predicate_key_arguments` per predicate named by `rule-key-arguments-missing`, one `review_scenario_feasibility_unknown` per scenario, and one `review_agent_requirements_unapproved` queue for the requirements `agent-requirement-unapproved` lists. Blocking violations stay review actions as before.
  - The schema upgrade action depends on the source-rewriting actions, so approving it approves what it does. `kibi migrate` no longer plans quality actions from a branch store that was never synced (it marks the `quality` domain incomplete instead of listing every authored relationship as missing), and plans check findings for a schema 5 store before the upgrade.
  - `kibi migrate --yes` and `--dry-run` perform or preview the same backfill and re-derivations. The audit record gains `entityOriginBackfill`. Both paths are idempotent. A pre-existing quirk is fixed: the symbol-granularity step is no longer reported (or counted in the audit) when the upgrade did not include it.
  - `kibi sync` checks every requirement before failing on proposition-complete ingestion and lists all failing files in one error, with a pointer to `kibi migrate`.
  - New blocking check rules: `superseded-requirement-open` (a requirement another requirement `supersedes` must have `status: closed`; supersession cycles are reported once per cycle, naming every member and edge) and `source-path-dangling` (an authored `source` frontmatter field must name an existing workspace path, with any `#anchor` ignored, an existing entity id, or an http(s) URL; a missing `source` is fine).
  - `kibi migrate` repairs both at any schema version. `close_superseded_requirements` (automatic) sets `status: closed` on every superseded requirement that is not closed, editing only the status line. `source_path_rewrite` (automatic) repairs every authored `source` value that is redundant or dead; the authored field is dead data, since the compiled `source` is always the entity's own file and Kibi never writes the field. A value naming another knowledge file by its pre-canonical path (`documentation/<lane>/...`, or `<lane>/...` relative to the knowledge root) is pointed at that file under `.kb/` (evidence `rewrites: {entityId, file, from, to}`). A value naming the entity's own file (pre-canonical or `.kb/` spelling, `./` and `#anchor` ignored, compared case-insensitively) and a dangling value Kibi cannot map are removed (evidence `removals: {entityId, file, from, reason: self | dangling}`). Other existing workspace paths, http(s) URLs and entity ids are left alone. A removal deletes only the source line through the new `withoutTopLevelField` helper, which refuses multi-line values and any edit that would change another key; such a value gets a `review_source_path_dangling` action, its only remaining use. `kibi check` maps each `source-path-dangling` finding to the same automatic action, and its suggestion now says that `kibi migrate` removes or rewrites the value. Supersession cycles stay `review_supersession_cycle` actions. `kibi migrate --yes` and `--dry-run` perform or preview the same repairs, and the audit record gains `supersededRequirementsClosed`, `sourcePathsRewritten` and `sourcePathsRemoved`.
  - New advisory check rules: `symbol-owner-superseded` (symbols whose every owning requirement is superseded or deprecated; at most 25 per check plus a summary), `adr-unlinked` (accepted ADRs nothing links with), `adr-proposed` (info; ADRs still proposed) and `requirement-rationale-missing` (human- or agent-authored requirements with no `rationale`, no `## Rationale`/`## Why` section and no linked ADR; at most 25 per check plus a summary). Each maps to a migration review action (`review_symbol_owner_superseded`, `review_adr_unlinked`, `review_adr_proposed`, `review_requirement_rationale_missing`). `subject-key-identity` also reports one subject or claim minted as several active facts, and `subject-key-shape` also reports property keys that number a clause.
  - `kibi migrate --apply-safe --format json` and every `--input` JSON route print only the JSON result on stdout. Progress from the commands they run along the way (sync, branch ensure, migrate) now goes to stderr instead of landing ahead of the JSON.
  - New optional requirement field `rationale` (a non-empty string): why the requirement exists. It is explanation only and never part of the checked meaning or the semantic fingerprint.

  ## Migrating
  1. Update `kibi-core`, `kibi-cli` and `kibi-mcp` together.
  2. Run `kibi migrate --format json > plan.json` and review it. Expect one `entity_origin_backfill` action (its evidence counts the entities per type), one `semantic_inventory_rederive` per drifted requirement, one `close_superseded_requirements` action listing the superseded requirements that are still open, one `source_path_rewrite` action listing the source values it will rewrite or remove, and review actions for anything you must decide. A KB already at schema 6 still gets the two lifecycle actions, because their findings now block `kibi check`.
  3. Apply the automatic actions: `kibi migrate --apply-safe --approved-plan-hash "$(jq -r .planHash plan.json)"`. This stamps origins, re-derives inventories, closes superseded requirements, repairs redundant or dead `source` fields, writes schema 6 to `.kb/manifest.json` and syncs. `kibi migrate --yes` does the same without a plan.
  4. Run `kibi migrate --format json` again for the remaining review actions. For each `review_exception_unapproved`, either record who approved the exception (`approved_by`, plus `approval_ref`) or remove its `exempts` link. For each `semantic_inventory_review`, follow the listed `kibi model` and `kb_upsert` steps. For each `review_predicate_key_arguments`, declare `key_arguments` only if the predicate really is single-valued per key. For each `review_supersession_cycle`, decide which requirement is current, delete the `supersedes` link that points at it, and close the others. A `review_source_path_dangling` appears only for a `source` field Kibi cannot edit safely (one spanning several lines, for example); have a person remove it by hand, or replace it with the single line the action names. The advisory queues (`review_symbol_owner_superseded`, `review_adr_unlinked`, `review_adr_proposed`, `review_requirement_rationale_missing`) do not block and can be worked through over time.
  5. Commit the rewritten `.kb/` files. The origin backfill touches every entity file once; rerunning `kibi migrate` changes nothing.

- 1012d1c: `kb_search` now answers questions. Ask it "how should Kibi handle a detached HEAD?" and it returns the current requirements that govern the topic, what they require to stay true, the decisions behind them and what verifies them, with superseded requirements listed separately so they are never read as current policy. Each governing requirement also says what the existing checks report about it (contradictions, infeasible scenarios, approved exceptions and what is still undecided), and the answer names the KB snapshot it came from. A warm `kibi search`, CLI start-up included, now takes about 2 seconds instead of 4 to 6 on the KBs we measured (Kibi's own and a 110-requirement application KB).
  - The default `rankingMode` is `intent-v1`; pass `rankingMode: "legacy"` for the previous lexical ranking. Question words, including the frame of "what governs X?" and "what must stay true when X?", are ignored, terms are stemmed and weighted by rarity, and superseded, deprecated or rejected entities are ranked lower with a `demoted:` reason. Results flag `ambiguous` when the top matches are too close to call and report `truncated`.
  - New `answer` input (default true) adds `data.answer` (`kibi.search-answer.v1`): `governing` requirements with `via`, linked `facts`, `scenarios`, `tests` (direct or reached through a scenario, marked by `via`) and `adrs`; `rationale`; `notGoverning` with `supersededBy`; `observations`; a `note` that absence is not evidence. It follows `supersedes` chains to the current requirement and stays under 16 KB, clipping titles and dropping lower-ranked entries when needed.
  - Each governing requirement carries a `verdict` (`contradiction`, `infeasible`, `unknown` or `none`) with the domain-contradiction and scenario-feasibility `witnesses` that name it, `exceptions` (requirements that `exempts` it, with `approvedBy`) and `unknowns` (unresolved rule overlaps, scenarios of unknown feasibility, ambiguous or ontology-gap clauses, a missing clause ledger, or checks that could not run). `rationale` ADRs carry their `source` path and a decision `excerpt`. The answer-level `scope` gives `branch`, `snapshotId` and `syncedAt`. Under the byte ceiling, excerpts are dropped before any governing requirement and a verdict keeps its status when its witnesses are dropped.
  - kibi-core: `discovery:search_answer_verdicts_json/2` computes those verdicts for the named requirements only (no whole-KB scan), reading functional-predicate declarations once per call instead of once per compared rule pair; `status:status_scope_dict/1` reports the attached snapshot id and sync time without a freshness scan.
  - Latency: the answer layer fetches edges, entity rows and verdicts in a handful of batched engine queries instead of one round trip per hop and per linked entity, graph neighbours of the ranked matches load in one query, Markdown bodies are read once per search, and each candidate is tokenized once across both ranking passes.
  - Graph links in the answer are discovery, not proof, and a `none` verdict means no check named the requirement; use `kb_check` and `kb_coverage` for full consistency and proof status.

### Patch Changes

- 89870c1: Bootstrap now checks its write actions before review and application, so ordinary require/forbid claims can be applied without malformed facts or semantic-inventory failures. Invalid and ungroundable claims remain cited authoring follow-ups; product intent receives priority over repository observations, and excluded or unreadable candidates are reported. Deterministic failures stop in a terminal journal with committed actions listed and guidance to re-plan; interrupted writes still recover.

  Encode polarity as an `eq` boolean `true` comparison with a require/forbid modifier in the shared strict builder, retaining existing stable IDs. Add writer-schema and semantic-inventory preflight, per-claim extraction diagnostics, task-list normalization, selection accounting, and terminal failure reporting through CLI/MCP status and result envelopes.

  Migration: KB schema 7 makes `strict-fact-shape` a blocking canonical check. Run `kibi migrate --yes`, then `kibi sync`. The migration rewrites legacy polarity-only property facts to the typed boolean encoding while preserving IDs, polarity, relationships, and document bodies. Other malformed strict facts require explicit correction; they are not treated as proof.

- 68298a6: Proof receipts no longer pile up: every `kibi prove` keeps only the receipts that can still decide proof, and the new `kibi proof compact` trims stores written before this release without changing any coverage decision. One failing step in a `command` proof integration now fails only the tests that own it when the command reports per-test results, and the `kibi prove` summary names the failing step. Freshness is computed from repository-relative paths and file contents, so CI and a local checkout of the same commit agree on what is proven.
  - Receipt compaction (`kibi.proof-receipt-compaction.v1`) runs on every ingest (`kibi prove`, `kb_ingest_proof`). It keeps the newest receipt, the newest passing receipt, and the newest receipt per scope and contract hash for the current binding and for the live snapshot. Kept receipts are the originals in their original order; ingest refuses any compaction that would not be an ordered subsequence. Per-test ingest results report `compacted`, the number of receipts dropped.
  - `kibi proof compact [--test <id>] [--dry-run] [--json]` applies the same policy once to an existing store against the live snapshot and each test's current binding. Only the `proof_receipts` frontmatter block is rewritten; invalid histories are reported as skipped and left untouched. `kibi proof prune` now patches the same block instead of re-rendering the whole document.
  - `command` integrations receive `KIBI_PROOF_TEST_REPORT`. A `kibi.proof-test-report.v1` written there (`tests[].test_id`, `outcome`, `steps[]` with `step_index`, `command`, `outcome`, `exit_code`) partitions the run: each test is ingested against an artifact built from its own steps, and partition artifacts are kept next to the whole-run artifact as `<integration>.<outcome>.json`. A missing, malformed or incomplete report, or a failing process whose report blames no test, keeps the previous whole-run evaluation. Each `runs[]` entry of the summary carries `attribution` (`per_test` or `aggregate`), `attributionReason` and `failedSteps`.
  - The workspace snapshot keys each path in Unicode NFC. Receipt bindings locate the test document and each symbol's `sourceFile` through a normalized repository-relative path; a `sourceFile` outside the repository contributes the fixed `outside-workspace` marker instead of local file content. Ingest and coverage share one binding computation (`currentReceiptBindingHash`). Existing snapshots and bindings for ASCII, in-repository paths are unchanged.

- 1012d1c: Kibi keeps answering from the right place when you work in a git worktree, a detached checkout, or on a machine without Prolog. Host launchers no longer pin the MCP server to the first workspace, so per-call workspace routing keeps working, and a missing Prolog runtime points at `kibi doctor` instead of failing opaquely.
  - Claude Code, Codex, Cursor and Z Code launchers set `KIBI_MCP_ATTACH_ROOT` instead of `KIBI_WORKSPACE`; the server starts in that directory without disabling routing. `KIBI_WORKSPACE`, `KIBI_PROJECT_ROOT` and `KIBI_ROOT` still pin.
  - A detached HEAD whose commit is the tip of exactly one local branch attaches that branch's KB.
  - `kb_status` reports `swipl_*` error codes with a `kibi doctor` remediation when the Prolog runtime cannot be resolved.
  - CI and publish check that the committed Claude hook bundle matches its source.

- Updated dependencies [f4c81c4]
- Updated dependencies [89870c1]
- Updated dependencies [ebb2491]
- Updated dependencies [9ab84a4]
- Updated dependencies [352d5a0]
- Updated dependencies [d25a626]
- Updated dependencies [a037b53]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
  - kibi-runtime@2.3.0
  - kibi-core@0.15.0

## 2.4.0

### Minor Changes

- f93dcdd: Bootstrap no longer learns only from the code. The agent now starts with a short interview: it asks where product intent already lives (issue trackers such as Jira or YouTrack, wikis, specs, decision logs), which sources are authoritative or stale, and reads them through its own connectors. The bootstrap plan records those sources and the intent claims harvested from them, so each requirement taken from a ticket or page cites it and the citation is part of the approved plan hash. Kibi still never contacts those sources itself.
  - feat(cli): `kb_plan_bootstrap` / `plan-bootstrap` accept `bootstrapContext.knowledgeSources` (id, kind, title, locator, authority, optional connector) and `bootstrapContext.intentClaims` (statement, sourceId, reference, optional excerpt). Both are normalized into `declaredContext` and bound into `planHash`. Grounded claims from authoritative or supporting sources become `req` candidates with `sourceKind: intent_claim`, citation evidence, and `text_ref: <sourceId>:<reference>`. Ungroundable claims become authoring follow-ups, stale sources are suppressed with `stale_knowledge_source`, and claims citing undeclared sources are reported as non-blocking diagnostics. A `needs_context` plan without declared sources asks for them.
  - feat(skills): `kibi-bootstrap` 3.1.0 leads with the source interview before planning; the MCP `/kibi-bootstrap` prompt and the Cursor and ZCode commands follow it.
  - docs: README, landing page, quick start, and install guide lead with a copy-paste agent setup prompt; manual installation moves behind a toggle.

- 676bac9: Kibi tools now answer from the workspace you are working in, in every harness. Hosts start the Kibi MCP server once per project and then let the agent work elsewhere, most often in a git worktree, and until now every lookup was answered from the original checkout's branch with nothing in the result to say so. Each call is now routed to the right workspace, and when that is not possible the result says which workspace answered and why.
  - Every tool accepts `workspaceRoot`, the absolute path of the directory the call is about. Host hooks fill it in automatically where they exist; any agent can pass its working directory.
  - Without it, the client's MCP roots are used when the client declares them (cached while the client reports changes), else the attached workspace.
  - Another workspace is served by a pooled child `kibi-mcp` started there (its own project-local install when present), at most four, retired after ten idle minutes. Async `kb_check` jobs started in a child are polled in that child.
  - Routing is limited to worktrees of the attached repository, directories under the client's roots, and `KIBI_MCP_ROUTABLE_ROOTS`. Refusals and failures fall back to the attached workspace with a `workspace_mismatch` diagnostic (`pinned`, `not_a_kibi_workspace`, `not_routable`, `unavailable`).
  - `KIBI_WORKSPACE` and its aliases pin the server and disable routing; `KIBI_MCP_ROUTING=0` disables it; routed children run with `KIBI_MCP_ROUTED=1` and never route further.
  - The frozen `tools/list` contract fixtures gain the `workspaceRoot` property on every tool.

### Patch Changes

- 22857bf: Adding or editing a symbol that lives in a decorated Python file no longer fails. With the Tree-sitter plugin active, `kb_upsert` aborted with "Cannot refresh incomplete source analysis … Python decorators are not evaluated" and rolled the write back, even though `kibi sync --refresh-symbol-coordinates` handled the same file. Upserts now bind the declaration the same way sync does, and coverage repair plans report those symbols as refreshable instead of failing.

  When the Kibi MCP server keeps running after Kibi is upgraded or reinstalled, its tools used to fail with a bare "Cannot find module …" error. The error now says the server is running from files that are no longer installed and must be restarted, and that the project CLI works meanwhile.
  - kibi-cli: targeted symbol coordinate refresh (`kb_upsert`) and `inspectCoordinateRepairs` pass `allowPythonDecoratorCoordinates`, matching `sync --refresh-symbol-coordinates`.
  - kibi-mcp: legacy `kb_symbols_refresh` helpers pass the same flag; tool failures caused by missing modules carry a restart hint.

- Updated dependencies [f93dcdd]
  - kibi-runtime@2.2.0

## 2.3.0

### Minor Changes

- db5376c: Projects can now opt into impact reviews that bind a change to its exact source, knowledge decisions and trusted analysis policy. Kibi validates both staged changes and a complete pull-request diff, rejects stale review evidence, and lets agents prepare an unauthored review template through the CLI or MCP instead of hand-assembling one. Every decision and reviewer field stays for an agent to write; preparation never approves or proves anything.
  - Add versioned impact policy and review schemas, immutable review fingerprints, reviewed Python decorator coordinate migration and the trusted aggregate `check-diff` command.
  - Add the read-only `prepare-impact-review --input` CLI route and `kb_prepare_impact_review` MCP operation; regenerate the bundled operation-access catalog for the agent integrations.
  - Keep the sample CI workflow inactive until it is adopted on a protected target.

### Patch Changes

- Updated dependencies [7aa1471]
- Updated dependencies [db5376c]
- Updated dependencies [db5376c]
- Updated dependencies [58083a1]
- Updated dependencies [555cf95]
- Updated dependencies [8622782]
- Updated dependencies [db5376c]
  - kibi-runtime@2.1.0
  - kibi-core@0.14.1

## 2.2.0

### Minor Changes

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

### Patch Changes

- 1137a99: Kibi's MCP server can be published under the GitHub owner's authorized Registry namespace. Its npm ownership metadata preserves the capital L in Looted, correcting the permission error that prevented Registry publication. Release preparation now keeps the Registry manifest version aligned with the npm package selected by Changesets.
  - Match npm mcpName and server.json to io.github.Looted/kibi-mcp.
  - Validate exact owner casing before packing or publishing release artifacts.
  - Synchronize Registry versions alongside plugin manifests after Changesets versioning.

- 6c72dd8: When a Kibi write is rejected, the result no longer claims it wrote to the KB or the workspace. Agents that read the `effects` list to decide whether to re-check or retry now see `failed` (with the error code) when an operation ran and stopped, and `not_applicable` when the input was rejected before anything ran. A `kb_delete` call that only returns a deletion plan now reports its writes as not applicable too, because `kb_apply_plan` performs them.

  Deleting an entity file that was created but not yet staged in Git no longer breaks later syncs. Before this fix, the leftover recovery receipt made every `kibi sync` fail with "Pending source is missing" until the branch KB was recovered. Adding or removing a symbol through `kb_upsert` or a deletion plan also no longer re-wraps unrelated long titles in `.kb/symbols.yaml`, which used to leave noisy diffs that the next coordinate refresh reverted.
  - cli: `toKibiResult` derives effect statuses from the envelope outcome. Error envelopes report declared effects as `failed` (carrying `error.code`) or, with `attempted: false`, as `not_applicable`; explicit `effectFailures` still take precedence. The CLI protocol marks input-validation errors as not attempted, and the MCP timeout envelope inherits the same rule.
  - cli: payloads can list `skippedEffects`, which the envelope reports as `not_applicable`; `kb_delete` sets it on plan-only results and its output contract declares the field.
  - cli: `kb_apply_plan` retires the pending-source receipt of every source it deletes (new `retirePendingSourceReceipt`), on first apply, replay, and journal recovery alike.
  - cli: authored YAML round-trips (symbol manifest, Markdown frontmatter, relationship shards) serialize with unlimited line width, matching sync and coordinate-refresh output.

- d6026da: Kibi's MCP server starts again in OpenCode, Cursor, and Codex. `kibi-mcp@2.1.1` was published against `kibi-runtime@2.0.1`, which predates the result-envelope helpers the server now imports, so the server crashed on load with a missing-export error. `kibi-mcp@2.1.0` is unaffected and can be used until this release is out.
  - Release `kibi-runtime` with `appendPayloadCountField` and `normalizeResultPayload` exported.
  - Raise the `kibi-runtime` dependency floor in `kibi-mcp` (and `kibi-opencode`) to the release that includes them, so an older runtime can no longer satisfy the range.

- c969e4c: Kibi now notices when the branch KB was compiled by a different Kibi CLI build. An older build can silently drop properties it does not know, and because sync skips unchanged files, a newer CLI never re-imported them while `kibi status` still said "fresh". Status now reports the store as stale with a `compiler_changed` reason, and the next `kibi sync` re-imports every source once.

  `kibi doctor` now tells you when your installed Git hooks were written by a different Kibi version, for example a pre-commit hook that predates the generated-manifest gate. Such a hook keeps running, so nothing looked wrong, but it silently skipped newer checks.

  Deleting an entity that has outgoing relationships no longer leaves those relationships behind in `.kb/relationships/` shards. The deletion plan now removes them together with the entity, so `kibi check` no longer reports source-relationship parity violations after an approved delete.
  - cli: sync stamps `compilerFingerprint` (a hash of the bundled entity property schema) into `sync-cache.json` and discards a cache stamped under a different contract. `kibi status` / `kb_status` add a `compiler_changed` stale reason (remediation `kibi sync`) and report `syncState: "stale"` until then.
  - cli: `kibi doctor` adds a "Kibi-managed hook sections" check that fails when an installed kibi-managed section in the effective hooks directory differs from the running CLI's template (remediation `kibi init`). The installer and the check share one template list.
  - cli: entity deletion plans (`kb_delete` → `kb_apply_plan`) add hash-bound source writes that remove the deleted entities' outgoing rows from relationship shards, via the new pure `renderShardWithout` shared with relationship deletion.
  - repo tooling (not published): `bun run proof:baseline:semantic` compares the proof baseline without re-proving by setting aside stale-evidence gaps, and `bun run proof:replay` replays the CI proof job from `proof.yml` in a clean clone.

- f01838e: Usage telemetry stays off by default for every client, and there is now a supported way to turn it on. Previously the only way to capture usage was to hand-write an MCP command line with `--diagnostic-mode`, which meant anyone using a shipped plugin recorded nothing at all and had no documented alternative. Operators can now opt in with an environment variable, and once they do, each row identifies the host, package version, and checkout that produced it, so behavior can be compared across editors, worktrees, and Kibi versions.
  - Honor `KIBI_DIAGNOSTIC_MODE=1` alongside the existing `--diagnostic-mode` flag, for hosts where a plugin owns the MCP command line.
  - Stamp `interface`, `host`, `package_version`, and `workspace_root` on every usage row.
  - Set `KIBI_MCP_HOST` from the Cursor and Codex launchers for attribution only; it never enables logging, and installing or enabling a plugin never starts telemetry.
  - Stop the bundled Cursor worktree resolver from hard-coding `--diagnostic-mode`, so a shipped launcher cannot enable capture on an operator's behalf.
  - Document the opt-in, what a row contains, and how to opt out in `docs/mcp-reference.md`.

- f01838e: Usage telemetry now records what a call actually returned. Since mid-August every MCP tool result was logged with a count of zero, so a search that returned 190 hits looked identical to one that found nothing, and acceptance reports drew conclusions from fabricated data. Result and violation counts are now read correctly, and a payload that genuinely cannot be parsed is recorded as unknown rather than as an empty result, so a broken logger can no longer look like a healthy but empty knowledge base.
  - Add `normalizeResultPayload` to the result-envelope module and use it in both the MCP and CLI diagnostic loggers, resolving the `{ structuredContent }` wrapper and the bare `kibiProtocol` envelope through one contract.
  - Record `result_count` and `violation_count` as `null` with a `count unavailable` summary when no payload is readable, and omit `zero_results` in that case.
  - Restore `protocol_version`, `result_version`, `result_status`, and `effect_failures` on MCP rows, and fix the mirrored CLI case where a wrapped envelope logged protocol fields but lost the count.
  - Treat unreadable counts as `insufficient_evidence` in the source-lookup acceptance metric instead of silently counting them as non-zero hits.
  - Cover the boundary with an end-to-end test through the real MCP tool registration and logger path; the previous helper-level tests passed throughout the outage.

- Updated dependencies [173ed66]
- Updated dependencies [f7c2d56]
- Updated dependencies [e5ab646]
- Updated dependencies [0d161a7]
- Updated dependencies [d6026da]
- Updated dependencies [6513324]
- Updated dependencies [f01838e]
- Updated dependencies [9e17968]
- Updated dependencies [f01838e]
- Updated dependencies [0128b56]
  - kibi-core@0.14.0
  - kibi-runtime@2.0.2

## 2.1.1

### Patch Changes

- 5d87559: MCP clients can discover Kibi in the official MCP Registry and see the exact npm package version they will run. After Kibi publishes a new `kibi-mcp` version to npm, GitHub Actions will publish the matching registry metadata using GitHub OIDC.
  - Add the official registry name to the npm package and describe its stdio transport in `packages/mcp/server.json`.
  - Publish registry metadata only after the corresponding `kibi-mcp` npm package has been published successfully.

- a53a8f5: Fixed `kb_job_status` crashing with "Cannot read properties of undefined (reading '\_zod')" on every call. The tool's annotations object was passed one parameter slot too far and landed in the output-schema slot, so the MCP server advertised a bogus output schema and the SDK's output validator crashed before returning the job state. The background-job polling flow (`kb_check` with `async: true` followed by `kb_job_status`) now works end to end, and the tool's annotations (title, read-only hints) are actually published on `tools/list`.
  - Pass the `kb_job_status` annotations in the `annotations` parameter of `addTool` instead of the `outputSchema` parameter.
  - Pin the call contract with an MCP round-trip test (unknown job returns a typed `kibi.job.v1` receipt; annotations appear on `tools/list`).

## 2.1.0

### Minor Changes

- c77b371: Proof coverage reaches every requirement that has honest end-to-end evidence: fourteen new packed end-to-end tests wire previously unproven scenarios (status freshness, conservative proof reporting, snapshot relevance, MCP model-requirement and freshness, schema version, strict modeling, plan-hash enforcement, OpenCode enforcement, briefing removal, Prolog/SPARQL adoption, check-gate enforcement, evaluator gold runs, batch diagnostics) into the proof ladder, and requirements that are historically retired can now actually opt out of E2E proof.
  - `kb_check` with `async: true` returns a `kibi.job.v1` receipt whose shape is declared in the tool's output contract, so hosts no longer reject the response schema mismatch on large KBs.
  - Authored `proof_exempt` / `proof_exempt_reason` frontmatter on requirement documents is now extracted and persisted; previously the exemption was silently dropped on sync.
  - The MCP JSON-Schema-to-Zod bridge converts `anyOf` unions faithfully for declared output contracts (input `oneOf` guards keep their intentional lenient behavior).
  - Proof-entity maintenance: stale `SYM-proof-runner` obligation removed from the journaled-engine harness contract, and `REQ-*` inline annotations repointed to the modeled verification-evidence requirement.
  - New proof obligations: `TEST-e2e-*` packed scenarios, `TEST-kibi-change-to-proof-evaluation-live` gold-corpus run, and `TEST-e2e-root-batch-diagnostics`; `runBatch` is exported from the curated suite runner for diagnostic reuse.

### Patch Changes

- b375e8f: This maintenance update brings the affected package code and tests into line with Kibi's Biome checks while preserving runtime behavior. It also replaces MCP non-null assertions with receiver-preserving method calls.
  - Format affected files, sort imports, and remove unnecessary template literals.
  - Preserve EngineClient `this` when forwarding optional Prolog methods.

- 783cc75: Capability plugins now participate at the real CLI/MCP call sites while default installs keep the same builtin-only behavior.

  Symbol analysis prefers the capability registry when available, ontology matching can compose activated packs for suggest-predicates, and external semantic classifiers run only from `kb_semantic_advisor` and `kb_compile_intent`. `kb_model_requirement` stays a modeling operation and does not call an external classifier. Sync/check/upsert/status/proof paths stay on deterministic builtin analysis. Distribution lists, pack scripts, and docs cover the new plugin packages; Jev remains opt-in.

- 783cc75: Capability plugins can now be loaded safely from a project's package.json without changing default behavior when none are configured.

  Kibi hosts a lazy, injectable capability-plugin registry shared by CLI and MCP. Builtin providers always register; optional packages load only when a capability is first used, with replace/augment/shadow mode rules and an allowlist that keeps external semantic classifiers out of sync/check/upsert/status/proof paths.
  - Add `packages/cli/src/plugins` host loader/registry, composition helpers, and source-analysis service
  - Wire `OperationContext.ensurePlugins` through CLI and MCP runtimes
  - Pass operation context through MCP semantic-advisor / model-requirement / suggest-predicates registration
  - Depend on `kibi-plugin-sdk` `^0.1.0` and re-export the registry from `kibi-runtime`

- 142d7ee: Semantic advisor and compile-intent responses that include capability-plugin provenance no longer fail host output validation. Agents and CLI clients can read `capabilityPlugins` stamps on successful envelopes instead of hitting `PROTOCOL_VALIDATION_FAILED`.
  - fix(cli): declare optional `capabilityPlugins` on kb_semantic_advisor and kb_compile_intent output contracts
  - test(cli): protocol regression for plugin-bearing semantic-advisor envelopes

- 217b044: Provider secrets now resolve the same way in every harness: existing process env wins, then project `.env.kibi` (or `KIBI_ENV_FILE`), then `~/.config/kibi/env`, with legacy `.env` only filling gaps (labeled `legacy_env`). Blank values are unset. `kibi doctor` stays import-free: package/capability/mode/declared for any plugin, plus static first-party Jev secret/model diagnostics from the real bootstrap attribution — never by re-reading files without the pre-bootstrap process snapshot, and never by executing plugin code.
  - Shared `bootstrapKibiEnvironment` with remembered process-key snapshot, blank-as-unset, and `legacy_env`
  - Doctor uses `resolveKibiWorkspaceRoot` + bootstrap `sources`; no `loadPluginPackage` / dynamic import
  - MCP `resolveWorkspaceRoot` delegates to the same canonical resolver
  - Re-export bootstrap helpers from `kibi-runtime`

- 16919be: MCP discovery no longer dies when one tool hits the host timeout. Timed-out reads cancel in-flight work without tearing down the shared engine, so parallel `kb_status` / `kb_search` / `kb_query` calls stop cascading into `Kibi engine connection closed`. Healthy `kb_status` reuses the session engine. Discovery tools that opt into `agentVisibleStructuredData` embed JSON in `content` for hosts that hide `structuredContent`.
  - MCP: abort-only on read tool timeouts; reset Prolog only for wedged mutations
  - MCP: `adaptProlog` forwards AbortSignal to EngineClient query/status/save paths
  - CLI: EngineClient settles pending RPCs once (abort vs response race-safe); cancel marks are per-connection
  - CLI: `executeStatus` prefers `ensureProlog` / session port; pass AbortSignal through status/query/search
  - MCP: opt-in `agentVisibleStructuredData` for kb_query/kb_search/kb_status only (preserves non-text content parts)
  - Documented engine limit: cancel skips queued requests but cannot interrupt an already-running Prolog goal

- Updated dependencies [783cc75]
- Updated dependencies [783cc75]
- Updated dependencies [217b044]
- Updated dependencies [188f875]
- Updated dependencies [8985874]
- Updated dependencies [aabd57f]
- Updated dependencies [db07d8f]
- Updated dependencies [f33a665]
  - kibi-runtime@2.0.1
  - kibi-core@0.13.0

## 2.0.0

### Major Changes

- 812c201: Kibi's proof layer is now runner-neutral: any test runner, script, or harness can prove requirements, and Playwright is no longer built into the proof model.
  - `kibi prove` replaces `kibi verify` as the single command to run configured proof producers and record evidence. Proof contracts (`kibi.proof-contract.v1`) declare explicit obligations (`symbol_id` + `target`) executed by a configured integration in `.kb/proof/integrations.json`; `kibi proof inspect` discovers test infrastructure deterministically; one producer run can satisfy many test contracts, and re-ingestion is idempotent.
  - Evidence moves to the `kibi.proof-run.v1` artifact (typed environment, run-level outcome, factual attempt history with `native_case`/`aggregate_run` provenance) evaluated into `kibi.proof-receipt.v1` receipts bound to the live snapshot, contract hash, and effective execution fingerprint. Command proof is the universal fallback, so every project can prove requirements without a first-party framework adapter; strict first-attempt policy never upgrades unknown attempt history into passing evidence.
  - Breaking removals: `kibi verify`, `kb_ingest_verification`, `kibi.playwright-run.v1`, `verification_contract`/`verification_receipts` entity fields (replaced by `proof_contract`/`proof_bindings`/`proof_receipts`), the `required_case_symbols`×`required_projects` Cartesian contract, and `retries` fields. Migrate by re-running `kibi prove` after bootstrap configures proof for your repository.

  DRY: hard cutover to the proof-evidence protocol across CLI, MCP, runtime skills, Prolog proof evaluation, coverage/repair/report surfaces, agent skills, and repository self-proof (packed e2e steps now execute through `kibi prove --all`).

### Minor Changes

- 4b8594f: Proof runs are now self-identifying, failures are attributable, and integration selection finally matches real repositories. `kibi prove` sets `KIBI_PROOF_RUN=1` in every producer child process, so runner configs that must behave differently under proof (disabling retries, for example) can branch on a stable marker instead of guessing from output-path variables — this fixes silent contract violations like proof runs executing with Playwright retries enabled. When a run fails, gap reasons now name the failing member results instead of an opaque "run did not pass", so one slow scenario no longer hides why four domain contracts were refused. `--integration` accepts multiple comma-separated ids, `--integration-except` skips integrations without `--all`, and a selector that matches nothing is now a loud error instead of a silent no-op.

  Two long-standing consumer sharp edges are fixed: the symbol compiler lock is stolen immediately when its recorded holder pid is provably dead instead of blocking writes for the full timeout, and `kb_suggest_predicates` now defers to the semantic advisor's nonlogical classification (`review_nonlogical`) instead of emitting predicate suggestions for rationale, example, or subjective prose.

  The built-in predicate catalog grows ten consumer-escalated families — fail-closed authorization, deployment preconditions, data-migration sequencing, diagnostic visibility, mutation authority, request deduplication, async boundaries, canonical identifiers, responsive breakpoints, and operational pauses — and retrieval ranking no longer lets an exact-pattern miss veto strong lexical and semantic evidence, so claims like "must complete in < 500ms", "read canonical data only", and "renderer-neutral persistence" now ground to precise predicates.

  Technical summary: `commandEnvironment` exports `KIBI_PROOF_RUN`; `evaluateContractAgainstRun` adds failing-member attribution to run-failure gap reasons; `prove` selectors parse comma-separated id sets with fail-fast empty matching; `acquireSymbolCompilerLock` steals well-formed locks with dead holder pids; `suggest-predicates` routes all-nonlogical inputs to `review_nonlogical`; `rankSchema` treats exact-score 0 as a miss rather than a veto; `resource_constraint`, `failure_behavior`, `migration_boundary_rule`, and `abstraction_boundary_rule` gain retrieval cues and intent rules; `predicate-catalog-5.ts` and `predicate-usage-hints-4.ts` add the ten new families.

- a379c9a: Long KB validation no longer dies at the tool timeout. `kb_check` accepts `async: true`: instead of holding the request until `KIBI_MCP_TOOL_TIMEOUT_MS` expires — which on large knowledge bases meant the CLI succeeding in seconds while the same check timed out at the MCP layer — the tool returns a `kibi.job.v1` receipt immediately and the check runs in a detached job. Poll the new `kb_job_status` tool with the returned `jobId` until it reports `succeeded` (full result envelope included) or `failed` (error message included). Jobs are process-local by design: bounded in-memory history, not persisted, dropped on server restart, so a stale `jobId` answers `unknown` with that explanation rather than a mystery error.

  Technical summary: `server/jobs.ts` adds the bounded job registry (`startJob`/`getJob`/`jobSnapshot`, oldest-finished eviction at 32); `tool-registration.ts` detaches `kb_check` into a job when `args.async === true`, keeping the synchronous path untouched; `registerAllTools` registers `kb_job_status` as an MCP-server-native companion outside the canonical operation catalog; `checkSpec` gains the documented `async` flag and frozen contract fixtures are regenerated.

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

- fdf0b3d: Packed `kibi-mcp` tarballs could previously ship without `dist/server/session.js`, which made the MCP server fail on startup with `Cannot find module '.../dist/server/session.js'` and left every `kibi_kb_*` tool unusable. The packaging pipeline now rejects incomplete builds before they can be packed or released, so dogfood and consumer installs always receive a complete server bundle.
  - Added a `dist/server/session.js` existence check to `scripts/verify-package-contract.mjs` so the `prepack` gate fails on stale or partial builds.
  - Added `dist/server/session.js` to the required-entry assertions in the packed tarball regression test (`cli-verify-tarball-core.test.ts`).
  - Made `kibi-mcp` build clean `dist/` before compiling (`clean` + `build` scripts) to prevent stale artifacts from surviving incremental compiles, matching the pattern already used by `opencode`, `codex`, `cursor`, and `vscode`.

- b14741a: MCP session tests can now replace the live Prolog process after a reset without
  rewriting the session module. That lets unit coverage exercise terminate and
  save-failure paths that previously required a real engine.
  - Add `_setPrologProcessForTests` as a test-only seam on the session process slot.

- b1682f1: Kibi CLI now preserves quoted Prolog text and large structured responses when reading optimization evidence. This prevents Unicode, escape sequences, nested metadata, and pipe-delivered JSON from being silently corrupted or truncated during SkillOpt evaluations.
  - Harden Prolog response parsing and atom/string escaping.
  - Normalize entity endpoints at graph and quality-evidence callers.
  - Use bounded paginated entity projection when full KB quality reads exceed the Prolog transport capacity.
  - Wait for stdout backpressure before completing JSON CLI operations.

- a3878e9: Unit coverage can now execute leftover defensive branches in CLI, MCP, and
  OpenCode without lowering Codecov gates. Previously unreachable catch,
  tie-break, workspace-escape, and package-walk paths are exported as small
  helpers and covered by in-process remaining-coverage tests.
  - Export leftover defensive helpers and add remaining-coverage tests.
  - Keep migration `--yes` and delete `migrationRequired` blocks unchanged.

- 05bff59: Server session state is now encapsulated behind accessor functions instead of live exported bindings. This is an internal robustness cleanup: the MCP server's mutable session state (Prolog worker, active branch, attached KB path, shutdown flag) previously lived in `export let` module bindings, which made state transitions invisible to consumers holding an old reference and made test resets fragile. Behavior, startup, branch switching, and shutdown semantics are unchanged.
- Updated dependencies [4b8594f]
- Updated dependencies [d53e77a]
- Updated dependencies [e09882a]
- Updated dependencies [a379c9a]
- Updated dependencies [b1682f1]
- Updated dependencies [ee0dc49]
- Updated dependencies [11ba1ef]
- Updated dependencies [7de82d4]
- Updated dependencies [812c201]
- Updated dependencies [30dbb06]
- Updated dependencies [5999143]
- Updated dependencies [c4c3832]
  - kibi-runtime@2.0.0
  - kibi-core@0.12.0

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

- 7654339: Predicate suggestions now abstain more safely when relevance is weak or bindings are unreviewed, while explaining candidate eligibility and rejection reasons.

  When a genuine ontology gap remains, agents receive a reviewable schema draft instead of an empty recommendation. Reusable launcher schemas and regression coverage improve guidance for consumer-local package resolution and process execution.
  - Add public applicability, binding-provenance, score diagnostics, abstention, and recommended-schema draft fields.
  - Add five launcher-oriented schemas, Cursor launcher coverage, MCP assertions, and reference documentation.
  - Preserve `requires_rule` relationship shards during source-first extraction and sync.
  - Compose multi-entity authored deletions targeting one source file into a single hash-bound write.
  - Fail packed E2E bootstrap immediately when shared npm installation exits unsuccessfully, preserving command output for diagnosis.
  - Scope explicit `kb_check --rules` diagnostics in the Prolog check path instead of evaluating the full rule aggregate first.
  - Fix Logic IR dependency extraction so positive stored rules remain ground and stratification checks terminate.
  - Normalize RDF-typed `rule_schema_id` references before rule verifiability lookup and cover the repair with Prolog regressions.

- 967cef7: kibi-mcp now speaks the latest stable MCP protocol revision (2025-11-25) and
  gives agent clients richer server metadata out of the box. When a client
  connects, the server identifies itself with a human-readable title,
  description, website URL, and Kibi logo icons, and includes instructions that
  steer agents toward the discover-then-mutate workflow. Documentation resources
  and prompts now carry display titles, so MCP client UIs can present them
  properly instead of falling back to raw identifiers.
  - Upgrade `@modelcontextprotocol/sdk` from ^1.26.0 to ^1.30.0 (protocol
    ceiling 2024-11-05 → 2025-11-25; tool input-validation failures now surface
    as tool-execution errors the model can self-correct, per SEP-1303).
  - Enrich initialize `serverInfo` with `title`, `description`, `websiteUrl`,
    and SEP-973 `icons`; add initialize-result `instructions`.
  - Migrate deprecated `server.prompt()`/`server.resource()` calls to
    `registerPrompt`/`registerResource`.
  - Add `title` annotations for all 21 tools and for all documentation prompts
    and resources; attach logo icons to documentation resources.
  - Update protocol-version tests to negotiate 2025-11-25 while asserting legacy
    2024-11-05 clients still connect.

### Patch Changes

- 7bc4f61: Symbol coordinates no longer vanish when agents edit symbols, and a stale warm cache can no longer hide the damage. Editing a symbol through Kibi now keeps its exact code location in compiled knowledge, and when compiled state ever loses those coordinates while everything else looks unchanged, the approved coordinate refresh actually repairs it instead of reporting "Imported 0". Refresh failures now stop the operation loudly instead of being logged and ignored, so proof gaps appear immediately rather than after the next full rebuild.
  - Source-first symbol upserts re-extract the canonical manifest + artifact entity before committing; authored `symbols.yaml` stays coordinate-free.
  - Sync cache v2: workspace-root-relative keys, `symbol-coordinates.yaml` fingerprinted with its manifest, explicit refreshes forced through persistence, cache written only after durable save.
  - Generated artifacts become identity-bound v2 records published atomically under a workspace symbol compiler lock; malformed artifacts fail closed everywhere.
  - New MCP/CLI regression suites plus a Prolog proof-stage regression cover persistence, warm-cache repair, and fail-closed behavior.

- Generated symbol coordinates now stay aligned with live source files during sync and source-first mutations, even when operations overlap or fail partway through. Coordinate artifacts are published and restored atomically, so callers do not inherit stale or half-written compiler state.
  - Add workspace-scoped symbol compiler locking and compare-before-restore artifact rollback.
  - Include coordinate artifacts and referenced source files in sync freshness fingerprints.
  - Support explicit `test-suite` granularity for intentionally coarse test anchors.

- b746960: Kibi now teaches and enforces requirement supersession in one consistent
  direction: the replacement points to the requirement it replaces. Reversed
  edges can no longer hide a newer contradictory policy merely by making that
  newer requirement non-current. Relationship checks also block authored links
  that have silently disappeared from compiled knowledge.
  - Document `supersedes` as new-to-old across bundled and generated skills.
  - Reject reversed supersession when tracked source history proves that the
    purported replacement predates its target.
  - Restrict legacy branch migration to literal-to-hashed storage conversion for
    the same exact Git identity; every cross-identity pair is refused.
  - Cover exact-Git branch policy conflicts and approved evolution with Prolog
    regression tests.
  - Preserve partial-upsert relationship projections and validate
    authored-to-compiled relationship parity.

- Updated dependencies [a2acea9]
- Updated dependencies [e3fd1f2]
- Updated dependencies [9e6fb3f]
- Updated dependencies [3d7d04f]
- Updated dependencies [7bc4f61]
- Updated dependencies [1ca62af]
- Updated dependencies [7654339]
- Updated dependencies
- Updated dependencies [3cb9545]
- Updated dependencies [8d25c5c]
- Updated dependencies [b97329a]
- Updated dependencies [4c75e4d]
- Updated dependencies [b746960]
- Updated dependencies [400e88c]
  - kibi-runtime@1.0.0
  - kibi-core@0.11.0

## 0.24.0

### Minor Changes

- Existing Kibi installations now receive an agent-guided migration workflow instead of opaque repair advice. Status, checks, and coverage expose one deterministic, hash-bound action plan; agents can safely apply only explicitly approved automatic repairs while semantic, proof, package, and operator work remains visible for review. This makes damaged or legacy KBs recoverable without direct `.kb` edits and gives every run an auditable post-application readback.
  - Add `kibi.migration-plan.v2` fragments to the 21-operation surfaces and support hash/action authorization in `kb_apply_plan` and `kibi migrate --apply-safe`.
  - Add lazy status/planning and deterministic schema, branch, storage, coordinate, and recovery action execution with workspace-root-safe CLI/MCP parity.
  - Refresh agent skills, traceability fixtures, and SkillOpt coverage for migration safety boundaries and five-axis closeout reporting.

### Patch Changes

- Updated dependencies
  - kibi-core@0.10.3
  - kibi-cli@0.21.0

## 0.23.1

### Patch Changes

- 584336b: Agents now get consistent guidance when execution proof, structural coverage, and KB freshness disagree. Current-contract E2E evidence is recorded as v2 without rewriting history, and full checks no longer report a contradictory weak-depth warning when the same live receipt already proves the scenario-backed test. Receipt freshness repairs also identify the affected requirements and tests so agents can rerun the exact contract.
  - Share snapshot-bound proof evidence with full quality diagnostics.
  - Add bounded receipt-gap telemetry and v2-native remediation guidance.
  - Document and test the new receipt and proof-aware diagnostic requirements.
  - Refresh the mirrored usage skills and dogfood-derived SkillOpt expectations.
  - Keep the MCP package contract verifier self-contained with an explicit semver development dependency and matching workspace lock ranges.

- Kibi can now explain a missing or damaged branch-local KB without changing it. Agents receive a precise recovery path, preserving the existing store before a deliberate rebuild, and no longer need to guess whether a clean check also means a clean, fresh KB.
  - Add non-mutating branch-store inspection to status and a preview-first `kibi branch recover --apply` workflow.
  - Restrict branch migration to the detected historical `master` -> legacy `main` compatibility attachment; arbitrary branch moves are refused.
  - Refresh CLI/MCP status documentation, mirrored agent skills, and release-gate packed consumer coverage.

- ef75929: Kibi’s release checks now validate compiled package APIs and dependency ranges in isolated npm and pnpm consumers, while the usage skill and private SkillOpt evaluator report task completion, KB freshness, verification, proof, and accepted limitations independently. Consumer repositories keep ownership of their local artifact update scripts and dependency overrides.
  - Remove library-side consumer dogfood installers and retain release-only packed checks.
  - Add deterministic closeout expectations and dogfood-derived held-out cases.

- Updated dependencies [de7b85a]
- Updated dependencies [584336b]
- Updated dependencies
- Updated dependencies [ef75929]
  - kibi-cli@0.20.1
  - kibi-core@0.10.2

## 0.23.0

### Minor Changes

- 9d71304: Kibi can now compile a complete change intent into a reviewable, snapshot-bound plan before anything is written, then apply an explicitly approved plan only after rechecking its hash and live snapshots. The new operations reuse intent-aware discovery and semantic modeling, account for every proposition, surface current contradiction witnesses, and keep traceability proposals separate from executable steps until explicitly accepted.
  - Add the shared `kb_compile_intent` / `compile-intent` operation and deterministic `kibi.compile-plan.v1` result.
  - Add the guarded `kb_apply_plan` / `apply-plan` mutation boundary and `kibi.plan-apply-result.v1` result.
  - Add contracted verification ingestion through `kb_ingest_verification`, including snapshot-bound `kibi.verification-receipt.v2` case results.
  - Register the operation through the CLI and MCP parity surfaces with contract tests and documentation.

- Dogfood projects now get branch-local knowledge bases that follow the exact Git ref, actionable stale-source diagnostics, and a sanctioned relationship cleanup path. Verification receipts and packed package provenance are stricter and reproducible, while agents receive conservative symbol-recovery guidance and explicit interim-state signals. This prevents silent `master`/`main` drift and makes passing E2E evidence distinguishable from complete semantic proof.
  - Remove implicit branch-name normalization and add previewed legacy branch migration.
  - Add exact relationship deletion, v2 receipt/schema parity, status diagnostics, dogfood package manifests, and SkillOpt cases.

- 9d71304: Kibi search can now recover requirements from unfamiliar functionality wording and changed source locations when the host agent supplies semantic facets. Intent searches return deterministic ranking evidence, traceability graph evidence, and an explicit abstention signal for low-confidence results while preserving the existing lexical search behavior.
  - Add the `intent-v1` search ranking mode and source-location validation.
  - Expose semantic facet matches, source matches, graph paths, and query analysis in shared CLI/MCP structured output.

### Patch Changes

- 7ddbaff: Dogfood projects can now resume proof work without losing their declared test intent. Test entities persist a typed verification contract, workspace snapshots ignore receipt-only churn consistently, and the sync guard no longer mistakes quoted requirement prose for executable escape hatches. Explicit ontology gaps remain unresolved rather than being reported as missing logical proof.
  - Persist and validate `verification_contract.v1` through extraction, mutation, sync, and staged traceability KBs.
  - Version the receipt-stable workspace snapshot as `kibi.workspace-snapshot.v2`.
  - Make logic coverage inventory-aware and support Prolog-encoded semantic inventories.

- MCP startup now fails with the original dependency error instead of silently loading an unpackaged source file, and the CLI/MCP package contract is checked against the packed artifacts. The coordinated release also makes MCP require the CLI release that exports every operation it imports.
  - Preserve compiled-entrypoint import errors in the `kibi-mcp` launcher.
  - Require the compatible `kibi-cli` export surface and verify it in isolated package consumers.

- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [7ddbaff]
- Updated dependencies [9d71304]
- Updated dependencies
- Updated dependencies [9d71304]
  - kibi-cli@0.20.0
  - kibi-core@0.10.1

## 0.22.0

### Minor Changes

- 3ac9a89: Kibi now keeps a shared engine warm for each workspace and branch, so repeated
  CLI and MCP operations no longer pay SWI-Prolog startup or rewrite a complete
  RDF snapshot for every change. Existing branches migrate once to journaled RDF
  storage, while normal sync updates only changed sources and relationships.
  Writes keep their audit record transactionally, and the new storage commands
  make compaction and legacy exports explicit.
  - Add SWI `rdf_persistency` journal attach/save/compact/export and guarded legacy
    migration with generation metadata and old-client fencing.
  - Add the Node 18+ engine daemon, framed local RPC client, lifecycle commands,
    Node-only CLI/MCP runtime boundary, and delta sync batching.
  - Add journaled-engine requirements, scenarios, tests, and ADR-024.

### Patch Changes

- Updated dependencies
- Updated dependencies [3ac9a89]
  - kibi-cli@0.19.0
  - kibi-core@0.10.0

## 0.21.1

### Patch Changes

- Upserts now finish as one bounded commit, so an entity, its relationships, audit history, and branch snapshot succeed or fail together. Historical audit journals no longer remain locked after a write, and stale runtimes receive a clear restart instruction instead of hanging indefinitely. Timed-out Prolog work is terminated and reaped, including the process group, so later Kibi operations can continue safely.
  - Add `kb_commit_upsert/5` with branch-lock, snapshot, audit-lock, stage-marker, and single-save handling.
  - Attach persistent audit stores with `sync(close)` and use non-blocking stale-lock probes.
  - Route CLI upserts through the combined commit goal and manage Bun one-shot children asynchronously with TERM/KILL escalation.

- Updated dependencies
  - kibi-core@0.9.1
  - kibi-cli@0.18.1

## 0.21.0

### Minor Changes

- Coverage reports now distinguish structural linkage from a conservative end-to-end requirement proof. Users can see exactly which semantic, contradiction, scenario, E2E, symbol, or source-coordinate stage prevents proof, together with ranked repair guidance; executable test symbols also stop inflating production-coverage counts. Structured proposition ledgers and refreshed symbol coordinates now survive sync as queryable proof evidence.

  Current requirement ingestion now fails closed when assertive prose is missing from its ledger, drifts from its source hash or byte spans, duplicates an identity, or claims a modeled representation without exactly one same-key grounding fact. Markdown projects receive a compatibility baseline before new or semantically edited requirements are held to the contract, and explicit unresolved states remain usable without being misreported as consistency.

  Proof-bearing tests now keep append-only execution receipts tied to the current deterministic workspace snapshot. Coverage and status expose that snapshot through CLI and MCP, and missing, stale, failed, malformed, mismatched, future-dated, or unavailable evidence can no longer inherit authority from a durable `passing` label.

  Requirement coverage now turns proof gaps into a deterministic read-only migration plan. Users can work one validated dependency batch at a time, see when pagination makes a plan incomplete, and avoid applying downstream links or receipts before their semantic and graph prerequisites exist.

  Diagnostic usage evidence now drives a versioned workflow acceptance report. Users can enforce fresh advisor, validation, source-lookup, proof-recovery, receipt, and mutation-retry evidence from the CLI, while unfiltered CLI/MCP checks surface ranked project-local repairs without treating missing or stale telemetry as a pass.

  Distribution audits now compare the same six requirement-compiler behaviors across source, freshly packed CLI/MCP packages, and the binaries actually resolved by dogfood or pinned projects. Unsupported legacy capabilities remain explicit non-matches, executable provenance is inspected directly, and every project divergence needs a named upgrade or compatibility action.

  Diagnostic workflows now produce correlated evidence through both CLI JSON and MCP surfaces. Operators can run a read-only versioned remediation report that points to exact unmatched log events, preserves explicit missing-coverage work, and prevents advisor or preflight evidence from a different identified session or actor from counting as proof.

  Legacy prose can now be inspected one requirement at a time through a deterministic migration preview. The preview preserves existing code evidence, binds every extracted proposition to exact authored source, ranks project-local ontology candidates, and never emits an auto-applicable write.
  - Add the shared `kibi.requirement-proof.v2` Prolog evaluator and expose its rows, fresh receipt evidence, and summary counts through CLI and MCP coverage.
  - Persist generated symbol coordinates and symbol metadata into normal and staged RDF projections.
  - Preserve semantic-inventory JSON through mutation, sync, RDF storage, and query round trips, and refresh coordinates before extracting their manifest overlay.
  - Render proof state and proof gaps in the CLI coverage table, and classify symbol traceability roles explicitly.
  - Document the proof contract and update the bundled traceability skill to use proof outcomes instead of structural counts as its success boundary.
  - Add the versioned `kibi.semantic-inventory.v1` boundary to CLI/MCP preflight, upsert, modeling plans, and Markdown sync, with packed-package E2E coverage.
  - Preserve JSON Schema `const` values through MCP's Zod adapter so source and packed tool contracts enforce and advertise the same inventory version.
  - Add append-only `kibi.verification-receipt.v1` validation, RDF/Markdown persistence, snapshot-bound freshness checks, explicit repair gaps, and CLI/MCP workspace-snapshot parity.
  - Discover project-local predicate schemas from normalized RDF, withhold write plans for unbound ordered arguments, and accept exact `schemaId`, `argumentBindings`, and reviewed `polarityHint` inputs for conservative completion without lexical guessing.
  - Attach source-bound strict, predicate, and rule witnesses to contradiction diagnostics, preserving unresolved rule overlap as incomplete analysis in requirement proof.
  - Add `kibi.repair-plan.v1` to requirement coverage with stable plan IDs, per-requirement dependency batches, pagination fail-closed behavior, validation workflows, and non-auto-applicable sequential mutation policy across CLI and MCP.
  - Add `kibi.telemetry-acceptance.v1`, exact mutation fingerprints, coverage recovery/receipt event fields, the `usage-metrics --require-acceptance` gate, and telemetry-backed full-check quality diagnostics.
  - Add `kibi.distribution-parity.v1`, executable-derived runtime provenance, stable semantic normalization, action-bound project divergences, and packed/project-resolved E2E fixtures for the six requirement-compiler capabilities.
  - Add CLI JSON diagnostic logging, opaque session/actor correlation, and the deterministic read-only `kibi.telemetry-remediation.v1` report and command.
  - Add `kibi.legacy-migration-plan.v1` to CLI and MCP coverage with fail-closed source binding, exact proposition inventories, schema-provenance ranking, deterministic pagination, and packed read-only E2E coverage. Requirement-only `semantic_text` now carries authored prose independently from `text_ref` evidence, and semantic source drift blocks review application.

### Patch Changes

- Updated dependencies
  - kibi-core@0.9.0
  - kibi-cli@0.18.0

## 0.20.1

### Patch Changes

- Kibi MCP now stays on the server version that was explicitly launched when it is used from a workspace without its own package manifest. This prevents an ambient cached installation from replacing the local server and silently dropping fresh status and logic behavior.
  - Require a discovered workspace `package.json` before resolving a project-local MCP package.
  - Add regression coverage for non-package workspaces and preserve genuine stale-package detection for package-managed workspaces.

## 0.20.0

### Minor Changes

- a52b592: Kibi can now turn a requirement’s assertive prose into reviewable, typed logical models while keeping the original wording for people. Conditional rules, obligations, permissions, prohibitions, exceptions, bounded quantities, and temporal qualifiers are validated before they enter the knowledge base, and contradictions can report structured witnesses instead of relying on executable text. Existing requirements remain compatible and can be migrated or backfilled deliberately.
  - Add versioned `kibi.logic.v1` IR, safe bounded Prolog interpretation, rule schemas, rule facts, provenance, and contradiction checks.
  - Extend the semantic advisor with proposition inventories, typed alternatives, source spans, shadow audits, and logic apply plans.
  - Preserve rule fields and `requires_rule` through CLI, MCP, Markdown, Prolog, and schema validation surfaces.
  - Add rule safety, rule verifiability, and semantic completeness checks plus schema-v4 migration metadata.

### Patch Changes

- 87b5830: Non-interactive MCP clients can now inspect Kibi branch status without an unnecessary approval prompt. The status operation is explicitly advertised as read-only, non-destructive, idempotent, and closed-world, matching its existing behavior.
  - Add MCP tool annotations for `kb_status`.
  - Extend registration and frozen tool-contract coverage.

- 5e4e126: Agents no longer treat Kibi's CLI as an MCP fallback. MCP tools and the trusted project-local CLI are presented as peer surfaces over the same 18 operations, and agent guidance now selects whichever interface is visible and approved in the current environment. The CLI's `--input` JSON routes remain first-class for agent automation, with no preference order implied.
  - Reframe `kibi-usage` Interface Selection and the operation-access preference column to peer surfaces.
  - Update OpenCode prompt injection, enforcement, and init-kibi guidance.
  - Update the MCP init-kibi prompt and the staged-impact evidence resolution text.
  - Re-sync the Cursor and Codex skill bundles.

- 69a278a: The MCP server now reliably reports fresh status after a write in the same session. A same-version project-local kibi-mcp copy no longer causes the launcher to abandon the running local build for a published store copy, so local dogfooding and unreleased fixes are honored. `kb_status` also invalidates the Prolog query cache before evaluating, so it always reflects the current workspace state rather than a stale earlier-in-session result.
  - Only re-enter the project-local kibi-mcp on a genuine version mismatch; matching versions keep the running build.
  - Invalidate the PrologProcess query cache before `kb_status` so freshness is read-after-write consistent.
  - Stabilize the same-session status test with polling and update resolution/mock tests.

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

- 3ede96b: The semantic advisor and predicate suggester are now explicitly identified as read-only MCP tools, so non-interactive clients can safely run modeling checks without prompting for approval. Newly created empty branch stores are also persisted immediately, preventing a successful first read from leaving later reads in an unstable state.
  - Mark `kb_semantic_advisor` read-only and idempotent in the MCP tool annotations.
  - Mark `kb_suggest_predicates` read-only and idempotent in the MCP tool annotations.
  - Save a newly attached empty branch KB before serving subsequent requests.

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
  - kibi-core@0.8.0

## 0.19.2

### Patch Changes

- 610b5be: Generic agents can now discover and load Kibi's bundled skills through a documented MCP-first flow, with a structured CLI fallback when MCP is unavailable. Skill tools also advertise that they are local, read-only, idempotent operations so compatible agent hosts can present safer tool affordances without treating those hints as authorization.
  - Add host-neutral progressive-disclosure onboarding guidance to the agent and MCP references.
  - Advertise MCP behavior annotations for `kb_skills_list`, `kb_skills_load`, and `kb_skills_read`.

- e21c62e: Stopping Kibi MCP during an active search now cancels the Prolog work immediately instead of leaving shutdown blocked behind the request. Both SIGINT and SIGTERM complete graceful parent shutdown and reap the SWI-Prolog child.
  - Register graceful shutdown for SIGINT as well as SIGTERM.
  - Terminate the Prolog worker before awaiting in-flight request settlement.

- Updated dependencies [80d5173]
- Updated dependencies
- Updated dependencies
- Updated dependencies [28dba1f]
- Updated dependencies [b2b1792]
- Updated dependencies [610b5be]
  - kibi-cli@0.16.0
  - kibi-core@0.7.1

## 0.19.1

### Patch Changes

- 6abc7ea: Operators can now run semantic requirement analysis through the dedicated `semantic-advisor --input` CLI route with the same JSON contract and deterministic suggestions as MCP. MCP and upsert analysis now reuse the shared CLI implementation, so ambiguity witnesses and modeling advice stay aligned without starting Prolog.
  - Move semantic-advisor analysis, types, coverage evaluation, and execution into size-bounded `kibi-cli` modules.
  - Replace the MCP semantic-advisor implementation with a thin shared-executor adapter and update upsert imports.

- 212fe1c: CLI and MCP checks now run the same validation executor, so both interfaces report the same violations for equivalent inputs. The CLI retains its staged workflow, fix suggestions, path overrides, dry-run behavior, and human-readable output while JSON input gains explicit parity coverage for impact diagnostics.
  - Route non-staged CLI validation and MCP `kb_check` through the shared check executor.
  - Preserve CLI advisory-quality and exit-code semantics in its adapter.
  - Add executable CLI/MCP check parity and JSON impact-option coverage.

- 8c3a2e9: CLI and MCP operation changes now have an executable semantic parity safety net. Contributors get immediate failures when an operation is missing, duplicated, or returns transport-specific business data.
  - Add isolated seeded workspace fixtures for all 18 catalog operations.
  - Compare CLI JSON and in-memory MCP results after narrowly scoped volatile-field normalization.
  - Enforce exact catalog-to-parity-case registry completeness.

- 6c132ee: Operators can use `find-gaps`, `coverage`, and `graph` through either CLI flags or JSON input with the same results exposed by MCP. The existing `gaps` command remains available as an alias, while reporting defaults and traversal bounds stay unchanged.
  - Move find-gaps, coverage, and graph execution into shared `kibi-cli` operation specs.
  - Replace MCP reporting business logic with thin shared-executor adapters.
  - Route legacy reporting commands and JSON input through the shared operation protocol.

- 23e815a: Agents can now keep using Kibi when MCP tools are unavailable but a trusted project-local CLI is ready. Guidance across Cursor, OpenCode, and MCP documentation now selects the interface by capability and stops for operator action only when neither safe surface is available.
  - Replace MCP-exclusive guidance with the visible-MCP, trusted-CLI JSON route, and blocked state machine.
  - Preserve direct `.kb/` access prohibitions, discovery-before-mutation, sequential writes, and completion validation gates.

- 0a8a5d3: CLI and MCP users now receive real requirement-modeling and predicate-suggestion plans through the same shared operation executors. Prolog-backed status and reports work reliably again, nested skill commands accept JSON input, and compatibility errors no longer block parity verification.
  - Move modeling execution into `kibi-cli` and keep MCP handlers as thin adapters.
  - Split modeling internals into reviewable modules and use the operation workspace context for migration checks.
  - Restore compatible Prolog query, validation, deletion, and error behavior.
  - Align the MCP dependency range with the released CLI version and remove silent OpenCode catches.

- 212fe1c: Remote SPARQL SELECT queries now produce the same decoded rows through the CLI JSON route and MCP tool. Network access remains opt-in and HTTP(S)-only, while caller-provided timeouts retain their existing whole-second behavior.
  - Share endpoint, query, timeout, request, and result-decoding logic through the CLI operation executor.
  - Route CLI and MCP adapters through an explicit network port and verify parity against a local HTTP fixture.

- a0fee4a: MCP tools now delegate to shared operation executors in kibi-cli, ensuring semantic parity with CLI routes. Existing MCP clients keep the same public contract while gaining a single implementation path shared with the CLI.
  - Preserve all tool names, schemas, and wire formats without breaking changes.
  - Require the kibi-cli minor release that provides the shared operations catalog.

- c229a35: CLI and MCP operations now run through explicit, transport-neutral contexts while each transport keeps ownership of its own lifecycle. This makes one-shot CLI execution and persistent MCP sessions predictable without changing MCP tool behavior.
  - Add public operation runtime, capability-port, and lifecycle types to `kibi-cli`.
  - Add separate CLI and MCP runtime adapters with write-only MCP stamp refresh.
  - Route MCP registrations through runtime-backed operation specs while preserving timeout, diagnostics, and in-flight request handling.

- e71f1ce: Cursor dogfood sessions now keep each linked worktree as the Kibi data workspace while launching a compatible built MCP runtime from that worktree or its primary checkout. Invalid, stale, or unrelated builds are rejected without installing packages, and Cursor hooks offer the project-local CLI only as advisory guidance after explicit workspace trust.
  - Add deterministic build, runtime, SWI-Prolog, and package-version checks to the Cursor worktree resolver.
  - Preserve an explicit `KIBI_WORKSPACE` when the MCP diagnostic launcher starts from another runtime root.
  - Track MCP capability as `observed` or `unknown` and keep hook-driven CLI fallback non-executing.

- 6c132ee: Skill discovery now returns the same bundled metadata, content hashes, and declared resources through CLI JSON routes and MCP tools. This makes scripted CLI usage consistent with agent-facing skill loading while preserving the existing human-oriented `kibi skills` commands.
  - Share bundled skill list, load, and resource-read executors between CLI and MCP.
  - Exercise all three skill operations through the executable CLI/MCP parity harness.

- 212fe1c: CLI users can now validate and apply one MCP-shaped upsert payload through `validate-upsert --input` and `upsert --input`, including stdin input. Both transports now enforce the same relationship, contradiction, strict-fact, audit, symbol-granularity, durability, and rollback behavior.
  - Move validated upsert execution behind shared Prolog, filesystem, save, and symbol-refresh ports.
  - Keep MCP handlers as thin compatibility adapters and verify CLI/MCP graph-state parity.
  - Ensure a failed relationship prevents save and leaves no partial entity or edge state.

- 6c132ee: Operators now get the same query, search, and status results whether they use familiar CLI flags, JSON input, or MCP. Existing table output, discovery flags, ranking, pagination, relationship display, and status freshness behavior remain available while the execution paths can no longer drift independently.
  - Move query, search, and status business logic into shared `kibi-cli` operation executors.
  - Replace MCP discovery implementations with thin shared-executor adapters.
  - Route human CLI commands and JSON protocol input through runtime-backed shared operations.

- efa3c7e: Autopilot bootstrap synthesis now returns the same deterministic candidates, payoff guidance, and exact review-only apply plans through CLI JSON and MCP. Cold-start analysis no longer launches Prolog unnecessarily, making scripted bootstrap previews faster while preserving confidence and candidate safety bounds.
  - Share port-backed autopilot discovery, candidate construction, and result generation in `kibi-cli`.
  - Route `autopilot-generate --input` and `kb_autopilot_generate` through the same executor and parity harness.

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

## 0.19.0

### Minor Changes

- f1db710: Coverage reports now explain how deep each requirement's test evidence goes without changing existing covered/uncovered semantics. CLI users and MCP clients can distinguish direct passing e2e evidence, scenario-backed e2e evidence, unit-only evidence, nonpassing test evidence, scenario-only coverage, and no evidence at all. Typed test verification fields are honored before legacy e2e tag/path heuristics, so modern test metadata produces more reliable coverage labels.

  Technical summary:
  - Add additive `coverageDepth` / `coverage_depth` fields and coverage evidence lists to requirement coverage rows.
  - Classify coverage depth from direct requirement tests, scenario tests, test statuses, and typed `verification_scope` values.
  - Surface coverage depth in CLI table output and MCP structured coverage results while preserving existing summary and `coverageStatus` fields.
  - Allow typed `verification_scope` and `verification_perspective` test fields through CLI/MCP entity schemas and MCP upsert serialization.

- f1db710: Kibi check outputs now have a stable advisory diagnostics lane for auditability review signals. Operators and MCP clients can receive `qualityDiagnostics` alongside hard `violations` without advisory-only findings changing pass/fail counts or exit behavior. Existing staged impact failures, including symbol granularity violations, remain blocking. Source impact analysis now also highlights overly broad symbols, indistinguishable symbol coordinates, and mixed-purpose component/class ownership as review-only guidance.

  Technical summary:
  - Add the public `QualityDiagnostic` type with `error`, `warning`, `review`, and `info` severities plus explicit `blocking` semantics.
  - Preserve existing `violations`, `diagnostics`, and `impactDiagnostics` fields while adding MCP structured `qualityDiagnostics` output support.
  - Preserve explicitly filtered MCP `kb_check` rule semantics so advisory full-KB quality scans only run for unfiltered checks or requested impact diagnostics.
  - Clarify Codex and Cursor bundled agent guidance so targeted checks use explicit rules and final checks omit rules for full-KB `qualityDiagnostics` review.
  - Add quality diagnostic text formatting and shared blocking helpers that treat `blocking: true` or `severity: "error"` as hard failures.
  - Add non-blocking `multi_requirement_symbol_review`, `duplicate_symbol_coordinate_review`, and `component_mixed_purpose_review` impact diagnostics.

### Patch Changes

- 439cb2e: Kibi now makes semantic Prolog adoption easier to measure and debug. Diagnostic usage logs expose semantic advisor readiness, predicate suggestion outcomes, upsert semantic readiness, and contradiction failures as structured fields instead of generic success/error text. Operators can opt into predicate-link audits and get Prolog validation query-plan safety checked by default, with normal `.kb/config.json` overrides available when needed.

  Technical summary:
  - Add `predicate-verifiability` as a default-off KB check rule that flags `requires_predicate` targets whose `fact_kind` is not `predicate`.
  - Add `query-plan-safety` as a default-enabled KB check rule that flags Prolog validation clauses that place negation before later generator calls.
  - Enrich MCP diagnostic usage fields for `kb_semantic_advisor`, `kb_suggest_predicates`, and `kb_upsert`.
  - Classify requirement contradiction errors as `semantic_contradiction` validation failures with actionable hints.
  - Preserve semantic context in CLI sync/rebuild validation errors instead of reducing Prolog failures to `Query returned false`.
  - Extend prose coverage with real dogfood project A annotation time-key and merge-policy requirements.
  - Refresh changed Prolog check modules through the MCP aggregated check loader.

- 224f18b: Agents and hook users now get clearer guidance when behavior-changing staged files are missing Kibi impact evidence. The staged check points to the staged-impact workflow, explains that MCP KB writes do not automatically stage tracked markdown or manifest evidence, and tells users which files to stage before rerunning the hook. MCP validation also catches invalid relationship shortcuts earlier, and bundled skill loading makes follow-up resources easier to discover.

  Technical summary:
  - Add Prolog-backed relationship tuple preflight to `kb_validate_upsert` when invoked through MCP.
  - Improve invalid relationship and relationship-source mismatch guidance in MCP upsert flows.
  - Include declared skill resources in `kb_skills_load` visible text and missing-resource errors.
  - Update staged impact diagnostic docs and bundled Kibi usage resources for requirement-mediated behavior-fix evidence.

- Updated dependencies [48b65b9]
- Updated dependencies [f1db710]
- Updated dependencies [f1db710]
- Updated dependencies [439cb2e]
- Updated dependencies [f1db710]
- Updated dependencies [cb8d977]
- Updated dependencies [224f18b]
  - kibi-cli@0.14.0
  - kibi-core@0.7.0

## 0.18.1

### Patch Changes

- Symbol metadata writes now work consistently through MCP and the underlying Prolog schema. Agents can create source-linked symbol entities with `symbol_role` and `granularity_reason` metadata without hitting a transaction failure after JSON validation succeeds. This keeps behavioral-anchor traceability usable from the MCP-first workflow.

  Technical summary:
  - Add `symbol_role` and `granularity_reason` to the Prolog entity schema copies shipped by `kibi-core` and `kibi-cli`.
  - Serialize `granularity_reason` as a Prolog atom in `kb_upsert` transactions.
  - Add Prolog and MCP regression coverage for symbol metadata fields.

- Updated dependencies
  - kibi-core@0.6.5
  - kibi-cli@0.13.1

## 0.18.0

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

## 0.17.5

### Patch Changes

- Kibi now gives agents clearer guidance for the diagnostics flow, so the release notes should reflect that the bundled usage text and MCP logging story were tightened together.

  This update also keeps the package mirrors aligned where applicable, which helps downstream plugin consumers stay in sync with the canonical guidance.
  - Hardened bundled skill guidance for kibi usage.
  - Improved MCP diagnostic logging shape and validation hints.
  - Synced packaged skill copies where they are shipped with the release.

- Updated dependencies
  - kibi-cli@0.12.8

## 0.17.4

### Patch Changes

- 5d2975a: MCP integration tests that exercise kb.pl directly now reuse one persistent SWI-Prolog session instead of spawning a new process on every query under Bun. That cuts wall-clock time for the heaviest suites (for example `check.test.ts`) without changing test semantics.
  - Add `packages/mcp/tests/helpers/integration-prolog.ts` with `startIntegrationProlog` / `stopIntegrationProlog` helpers.
  - Migrate check, CRUD, upsert, and transaction-integrity integration tests to the shared-session fixture.

- Updated dependencies [71fcf0b]
  - kibi-core@0.6.4

## 0.17.3

### Patch Changes

- 5119f39: **Fix stale KB state in `kb_check` after runtime upserts.**

  Previously, after `kb_upsert` wrote runtime relationships and called `kb_save`, the MCP session's TypeScript-side `attachedBranchStamp` was not updated to match the new disk state. When `kb_check` (or any other tool) subsequently called `ensureProlog()`, it detected a stamp mismatch and triggered a `kb_detach` → `kb_attach` refresh cycle. This reload unloaded the in-memory RDF graph and reloaded `kb.rdf` from disk — but because the TypeScript stamp was stale, the reload happened even though the disk already contained the runtime relationships. In environments where background syncs or other processes could modify `kb.rdf`, this caused `kb_check` to evaluate against an outdated snapshot instead of the live KB state.

  **Changes:**
  - **`packages/mcp/src/server/session.ts`**: Export `attachedBranchKbPath` and add `updateAttachedBranchStamp()` so mutation tools can keep the session stamp in sync after saves.
  - **`packages/mcp/src/tools/upsert.ts`**: After `kb_save` succeeds, read the fresh disk stamp via `readBranchKbStamp` and update the session stamp. This prevents the next `ensureProlog()` call from triggering an unnecessary (and potentially destructive) refresh.
  - **`packages/mcp/src/tools/check.ts`**: Add `prolog.invalidateCache()` at the start of `handleKbCheck`, aligning read-only check behavior with `kb_graph` and ensuring no stale query cache interferes with violation detection.

- 53447ac: fix: prevent relationship loss on entity-only property updates in kibi-mcp

  When `kb_upsert` omits the relationships field (entity-only property update), existing relationships were silently lost because the handler only processed the provided relationship array. Now the handler queries the live KB for existing relationships when the field is not provided and includes them in the transaction, preventing accidental relationship deletion on property-only updates.

  Also fixes a syntax error in `fetchExistingRelationships` caused by incorrect indentation of the for loop body, which prevented compilation on Bun's indent-aware parser.

- Updated dependencies
  - kibi-core@0.6.3

## 0.17.2

### Patch Changes

- `kb_upsert` now warns when adding a `verified_by(req,test)` relationship to a requirement that has existing scenarios. The edge is still created, but the warning explains that direct req→test verification does not satisfy `symbol-coverage` for scenario-backed requirements — use `verified_by(scenario,test)` or `validates(test,scenario)` instead.
  - `kibi-mcp`: added non-blocking guidance in `handleKbUpsert` for insufficient direct req→test coverage links.
  - Added regression tests for warning presence/absence based on scenario configuration.

- Updated dependencies
- Updated dependencies [c810f5f]
  - kibi-cli@0.12.7
  - kibi-core@0.6.2

## 0.17.1

### Patch Changes

- 5fdcd46: MCP now re-validates the attached branch KB whenever the same-branch snapshot is externally rebuilt, so running `kibi sync --rebuild` no longer leaves a long-running server stuck on stale data. If refresh cannot be reconciled, requests fail fast with explicit `KbRefreshError` behavior instead of silently continuing from a stale attachment.
  - Added formal docs for same-branch KB freshness detection in MCP, including stat-based stamps and fail-closed retry semantics.
  - Clarified CLI behavior so `--rebuild` is documented as triggering MCP auto-refresh on unchanged branch attachments where applicable.
  - Added KB entities/ADR/requirements evidence and symbol traceability updates for the MCP session refresh path.

- 37ce479: Semantic advisor suggestions now recognize more requirement shapes found in real product repositories. Agents get reviewable predicate plans for build constraints, environment safety, schema invariants, coding standards, migration boundaries, absence/removal requirements, offline behavior, release gates, platform consistency, and preservation rules instead of falling back to generic prose.
  - Add built-in predicate schemas, usage hints, extraction, and advisor detections for ten product-audit families.
  - Extend deterministic prose coverage fixtures and MCP predicate/advisor tests for the new families.
  - Document the expanded advisory-only predicate coverage in agent-facing docs.

- 37ce479: Semantic advisor suggestions now avoid two broad false positives that came from product workflow prose. Generic user-facing “must use” requirements no longer route to coding-standard predicates, and generic “must pass before” workflow prerequisites no longer route to release-gate predicates unless the prose includes code/build/release cues.
  - Add negative coverage for product usage and checkout prerequisite prose in `kb_suggest_predicates` and `kb_semantic_advisor`.
  - Tighten `coding_standard_rule` and `release_gate_rule` exact scoring/detection to require domain-specific cues.

- 37ce479: Semantic advisor suggestions now cover five additional real-product requirement families from product KB audits. Agents can model abstraction boundaries, security configuration requirements, ordered strategy selection, refresh policies, and scoped authorization without falling back to generic ontology-gap observations.
  - Add built-in predicate schemas, usage hints, extraction, scoring, and advisor receipt suggestions for `abstraction_boundary_rule`, `security_configuration_rule`, `ordered_strategy_rule`, `refresh_policy_rule`, and `scoped_authorization_rule`.
  - Extend deterministic prose coverage fixtures and direct MCP predicate/advisor tests for the new families.
  - Document the expanded advisory-only predicate catalog in agent-facing docs.

- 37ce479: Semantic advisor suggestions now recognize more real-product phrasing without requiring users to rewrite requirements into catalog-shaped prose. Declarative absence, cap-at numeric limits, disabled-until guards, when/must conditionals, and deduplicated redundant request prose now produce reviewable strict or predicate modeling suggestions.
  - Add phrase-variant coverage for `absence_requirement`, strict cap-at properties, `guard`, `conditional_behavior`, and `idempotency_rule`.
  - Harden predicate keyword scoring so short keywords match whole words instead of substrings such as `event` inside `prevent`.
  - Preserve existing save/navigation ranking with exact commit-action scoring and explicit navigation keyword variants.

- 37ce479: Semantic advisor coverage now handles additional broad requirement shapes found in product KB audits. Requirements about documentation obligations, warmup behavior, visual layout consistency, enforcement location, reconciliation cleanup, throttling policies, migration-boundary variants, API-avoidance coding standards, and readiness ordering now produce reviewable semantic suggestions instead of generic observation gaps.
  - Add built-in predicate schemas and advisor detections for documentation standards, warmup policies, visual layout rules, enforcement-location rules, reconciliation rules, and throttling policies.
  - Extend migration-boundary, coding-standard, and temporal-order phrase handling for product-style requirement prose.
  - Expand deterministic coverage fixtures and direct MCP predicate/advisor tests for the remaining product-audit examples.

- Updated dependencies [5fdcd46]
- Updated dependencies [37ce479]
  - kibi-cli@0.12.6

## 0.17.0

### Minor Changes

- 9132558: Agents now get semantic modeling guidance before or during requirement writes. When a requirement contains machine-checkable prose, Kibi explains why Prolog cannot reason over it yet and suggests draft strict facts, predicates, ambiguity observations, or ontology-gap observations.

  This makes prose-heavy requirements visible as logic debt instead of silently accepting them as contradiction-checkable knowledge, while still leaving all suggestions advisory and reviewable.
  - Add a read-only `kb_semantic_advisor` tool for raw prose modeling suggestions before agents construct `kb_upsert` payloads.
  - Add MCP semantic advisor receipts with modeling suggestions for upsert validation and upsert responses.
  - Detect deterministic modeling signals for numeric, cardinality, conditional, permission, state/default, and modal prose.
  - Add usage hints to production predicate candidates and align the predicate catalog with semantic advisor suggestions, including rate-limit, exception, mutual-exclusion, dependency, ownership, retry, escalation, availability SLA, notification routing, idempotency, data residency, audit logging, consent, lifecycle, conflict-resolution, fallback, batching, and consistency predicates.
  - Add a prose coverage corpus evaluator so semantic advisor coverage is measurable rather than anecdotal.
  - Produce draft apply plans for strict-property suggestions, predicate suggestions, ambiguity observations, and ontology-gap observations, including multi-claim prose, thresholds, booleans, defaults, uniqueness, state memberships, state transitions, conditional behavior, temporal ordering, prohibitions, and comparative numeric constraints.
  - Document advisory v1 behavior and recommended repair paths.

## 0.16.1

### Patch Changes

- 909be41: Agents now get clearer guidance when modeling Kibi facts and predicates. Instead of opaque validation errors that encourage falling back to prose, common mistakes now point to exact snake_case fields and typed value payloads.

  The documentation also gives agents a compact path for choosing between requirements, strict facts, predicate facts, observations, and metadata. This makes semantic KB modeling easier to apply consistently across product projects.
  - Improve `kb_upsert` diagnostics for camelCase fact fields and incomplete strict/predicate facts.
  - Add modeling-helper warnings for low-confidence requirement downgrades and ontology-gap predicate suggestions.
  - Add modeling cheatsheet, MCP error reference, and product KB improvement prompt.

- c724c8b: Kibi now treats symbol granularity as a behavioral traceability decision instead of assuming every exported declaration is an equally precise target. Agents can model behavior hidden inside factory or composition expressions with manual behavioral anchors, while interfaces, type aliases, and enums no longer block valid coarse behavioral links by themselves. This makes traceability stricter where real behavior symbols exist and more flexible when extractors only see type-shape declarations.

  Technical summary:
  - Added `symbol_role` metadata for symbol entities.
  - Added shared role-aware symbol granularity helpers.
  - Updated MCP upsert and CLI staged checks to reject coarse links only when narrower behavioral symbols are available.
  - Documented manual behavioral anchors for extractor-miss cases.

- 7f4d51e: Kibi now uses more of SWI-Prolog's maintained standard library to make graph reporting clearer and to pilot derived validation facts internally. MCP users also get an opt-in remote SPARQL query tool for querying external RDF endpoints without changing Kibi's local RDF storage model. The new SPARQL surface is explicitly remote-only, validates HTTP(S) endpoints, and keeps network-dependent behavior outside the normal local KB query path.
  - Refactored Prolog relationship counting to use `library(aggregate)`.
  - Added an isolated CHR-derived facts pilot module for bounded validation facts.
  - Added a remote SPARQL client wrapper and `kb_sparql_remote` MCP tool.

- Updated dependencies [909be41]
- Updated dependencies [c724c8b]
- Updated dependencies [7f4d51e]
  - kibi-cli@0.12.5
  - kibi-core@0.6.1

## 0.16.0

### Minor Changes

- d3675be: Agents now have a guided way to turn prose requirements into ontology predicates instead of falling back to unstructured notes. The new predicate suggestion flow recommends reusable predicate shapes, returns a ready-to-apply `requires_predicate` plan when one fits, and produces an explicit ontology-gap observation when Kibi needs a new schema. This makes the ontology lane easier for agents to follow and harder to bypass accidentally.
  - Add `kb_suggest_predicates` with a broad built-in predicate catalog for state transitions, guards, persistence actions, accessibility, retention, resource constraints, feature gates, and events.
  - Return ranked predicate candidates plus deterministic `structuredContent.applyPlan` payloads for `fact_kind: predicate` or `review:ontology-gap` fallback facts, with `relationshipPlan` guidance for safe `requires_predicate` attachment.
  - Update MCP/runtime guidance so agents spell out requirement prose, request predicate suggestions, and only use prose observations when no candidate fits.

### Patch Changes

- 4d13def: Agents can now link requirements directly to class methods when that is the narrowest meaningful code symbol. Method-level symbol upserts use `ClassName.methodName` identities, with bare method names accepted only when they are unique in the file. This reduces unnecessary `extractor-miss` workarounds and keeps traceability closer to the behavior being changed.
  - Add qualified `method` symbols to parser-backed symbol analysis and staged symbol extraction for exported classes.
  - Include exported class methods in MCP symbol granularity validation so method-level `kb_upsert` calls are accepted without allowing duplicate bare-name collisions.
  - Update symbol granularity documentation to name class methods as narrow traceability targets.

- Updated dependencies [4d13def]
  - kibi-cli@0.12.4

## 0.15.3

### Patch Changes

- Timed-out MCP tool calls now recover cleanly instead of leaving stale Prolog workers behind. Follow-up Kibi tool calls should be able to continue with a fresh worker after a timeout, reducing the need for users to manually find and terminate wedged `swipl` processes.

  Technical summary:
  - Add MCP tool execution timeout handling with owned Prolog worker reset.
  - Classify timeout and Prolog worker reset diagnostics in usage metrics.
  - Harden interactive Prolog timeout termination and repeated termination cleanup.

- Updated dependencies
  - kibi-cli@0.12.3

## 0.15.2

### Patch Changes

- 8b73781: Bootstrap guidance is now easier for agents to apply correctly in OpenCode. The `/init-kibi` workflow and bundled Kibi usage skill explain that OpenCode can expose canonical `kb_*` MCP tools with a `kibi_` server prefix, and autopilot bootstrap output now includes an explicit `applyPlan` so agents can preview exact writes before asking for approval.
  - `kibi-mcp`: expose aggregate `structuredContent.applyPlan`/top-level `applyPlan` from `kb_autopilot_generate`, preserve `/init-kibi` as a post-hoc bootstrap prompt, mention it in visible output, and advertise typed fact fields in the `kb_upsert` input schema.
  - `kibi-opencode`: document the OpenCode `kibi_kb_*` tool-name convention in `/init-kibi` alias guidance and README.
  - `kibi-cli`: update the bundled `kibi-usage` skill with host-prefix guidance for OpenCode users.

- 35f3944: Kibi now records MCP tool failures with structured error categories and stages, so operators can tell persistence conflicts, Prolog runtime failures, lifecycle failures, and validation errors apart without manually inspecting raw logs. Usage metrics now surface those categories across all tools instead of only grouping `kb_upsert` failures, making incidents like stale snapshots or Prolog startup errors easier to diagnose.
  - `kibi-mcp`: add diagnostic error classification fields (`error_name`, `error_category`, `error_stage`, `error_summary`) to handler error rows in `.kb/usage.log`.
  - `kibi-cli`: extend `usage-metrics` reports with cross-tool error category, stage, and tool breakdowns while preserving existing upsert error summaries.

- Updated dependencies [8b73781]
- Updated dependencies [35f3944]
  - kibi-cli@0.12.2

## 0.15.1

### Patch Changes

- Kibi now blocks coarse symbol traceability when narrower source symbols are available. Agents that try to attach ownership, coverage, or executable identity to a module/file-level symbol must either link the specific function/class/type symbol instead or provide an explicit coarse-link reason, making lazy file-level ontology entries much harder to create accidentally. Existing repositories should run `kibi migrate --dry-run` and then `kibi migrate --yes`; the migration marks old coarse links as `legacy-link` so users can upgrade without breaking immediately on historical ontology data.
  - Add staged `symbol_granularity_violation` enforcement for coarse symbol manifest relationships when changed source files expose granular symbols.
  - Add MCP `kb_upsert` validation that rejects unjustified coarse symbol traceability before writing to the KB.
  - Bump the KB schema version and teach `kibi migrate` to mark existing coarse symbol links with `granularity_reason: legacy-link`.
  - Add `granularity_reason` support for accepted coarse-link exceptions: `config-artifact`, `module-level-behavior`, `extractor-miss`, and `legacy-link`.

- Updated dependencies
  - kibi-cli@0.12.1

## 0.15.0

### Minor Changes

- Kibi can now start representing project-local ontology claims as structured predicate facts instead of prose-only notes. This is the first compatibility slice toward richer domain modeling: teams can define predicate schemas and store ground predicate claims while existing strict property facts continue to work unchanged.

  Add predicate ontology fact fields to the CLI entity schema, public schema export, TypeScript fact types, and Prolog schema validation. The new supported fact lanes are `predicate_schema` and `predicate`, with fields for predicate names, namespaces, arity, arguments, aliases, examples, and predicate polarity.

### Patch Changes

- Updated dependencies
  - kibi-core@0.6.0
  - kibi-cli@0.12.0

## 0.14.3

### Patch Changes

- MCP clients no longer see or call the removed `kb_briefing_generate` tool. This makes the public tool list match the supported Kibi workflow and avoids clients depending on a briefing surface that no longer exists. Mutations continue to work without producing pending brief artifacts.

  Technical summary:
  - Remove the briefing tool and pending marker implementation from generated MCP dist.
  - Update packed MCP E2E expectations so `kb_briefing_generate` is absent and unknown.

- Updated dependencies
  - kibi-cli@0.11.3

## 0.14.2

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

- Updated dependencies [4aa9830]
  - kibi-cli@0.11.1

## 0.14.1

### Patch Changes

- fb0e3ec: MCP server startup now detects when a running process was launched from a stale installation path and automatically re-resolves the current project-local package. This prevents the module-not-found errors that could occur after upgrading kibi-mcp when a package manager, editor, or launcher had cached an old resolved path. The packed upgrade regression now runs reliably in CI by checking out the source fixtures it needs and hydrating legacy pnpm fixture dependencies before the offline current-package upgrade. Users can inspect startup resolution at any time with `--print-resolution` and enable debug diagnostics via `KIBI_MCP_DEBUG=1`.
  - Added startup-resolution module with stale-vs-current path comparison
  - Added `--print-resolution` flag to kibi-mcp for diagnostic startup path inspection
  - Added `KIBI_MCP_DEBUG=1` env var support for resolution diagnostics on stderr
  - Added project-local re-entry when stale running package is detected
  - Added clean-package-tarballs script for packed artifact hygiene
  - Fixed packed e2e CI source checkout for MCP upgrade and tarball verification jobs
  - Fixed pnpm packed upgrade regression setup so legacy fixture dependencies are available before offline current-package upgrade

## 0.14.0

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

## 0.13.0

### Minor Changes

- 5f715a5: Kibi now automatically respects your repository's `.gitignore` rules during knowledge base discovery. Files ignored by Git — as well as tool directories like `.sisyphus` and `.opencode` — are no longer treated as domain knowledge sources. This prevents draft and build artifacts from polluting your knowledge base.
  - Added documentation describing the repository ignore policy and hard-denied directories.
  - Clarified that Kibi honors repository `.gitignore`, nested `.gitignore`, and `.git/info/exclude` during `kb_autopilot_generate`, briefing generation, and discovery.
  - Documented that global Git excludes are not honored in v1, and that automatic cleanup of previously-discovered KB entities is out of scope for this release.
  - Integrated a note about ignore-aware file-event skipping in the OpenCode plugin README.

### Patch Changes

- Updated dependencies [5f715a5]
  - kibi-cli@0.10.0

## 0.12.1

### Patch Changes

- Kibi now supports fully automated requirement modeling and schema migrations, allowing repositories to stay up-to-date with the latest contradiction-safe modeling standards without manual intervention. The new system enforces strict readiness levels for requirement/fact pairings and automatically downgrades low-confidence claims to non-blocking observations to ensure high precision in conflict detection.
  - add `kibi migrate` command for automated KB schema upgrades
  - implement strict readiness checks and confidence-based modeling lanes
  - update MCP guidance and CLI documentation for automated contradiction workflows
  - extend inference rules to support v1 contradiction semantics (exact-value, range, polarity)

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - kibi-core@0.5.3
  - kibi-cli@0.9.0

## 0.12.0

### Minor Changes

- 4746f3f: Briefs no longer surface internal task-tracking artifacts (such as `.sisyphus/boulder.json`) as if they were meaningful project knowledge. Notifications are now specific-or-silent: a toast only appears when the brief can say what changed and why it matters. Previously, any `.sisyphus/` file edit could trigger a brief with generic content and produce a vague "a brief is available" notification regardless of whether it contained real domain context.
  - `kibi-cli`: adds `isOperationalArtifactPath(pathLike)` helper, exported as `kibi-cli/operational-artifacts`, matching `.sisyphus/**` paths as operational task-tracking artifacts
  - `kibi-mcp`: filters operational artifact sources, entities, and citations before brief content is assembled so `.sisyphus/**` changes never appear in brief entities, citations, prompt blocks, or TLDRs
  - `kibi-opencode`: suppresses brief eligibility for operational-only source changes; adds specificity gate to toast delivery so generic/operational envelopes do not trigger notifications
  - `kibi-vscode`: applies same specific-or-silent semantics to VS Code brief watcher so generic/operational envelopes do not call `showInformationMessage`

### Patch Changes

- 2a00e15: Kibi discovery is now less noisy for broad agent queries. When agents send multi-intent natural-language searches, targeted domain-specific entities now rank above unrelated generic results. No-signal queries (containing only common stop words) return an empty result instead of arbitrary token-coverage matches. OpenCode agents are now guided to decompose broad queries into focused probes and follow up with exact `kb_query` lookups.
  - `kibi-cli`: Add stop-word filtering, hyphen normalization, plural normalization, and minimum-score threshold to `search-ranking.ts`; add synthetic regression corpus tests.
  - `kibi-mcp`: Add wrapper-level regression tests asserting improved ranking is preserved end-to-end.
  - `kibi-opencode`: Update injected agent guidance to instruct query decomposition with concrete examples.

- Updated dependencies [4746f3f]
- Updated dependencies [7880675]
- Updated dependencies [2a00e15]
- Updated dependencies [8d8ebf6]
  - kibi-cli@0.8.0

## 0.11.0

### Minor Changes

- 736f675: Add the interactive cold-start bootstrap flow and its regression coverage so the public MCP surface, OpenCode prompt wiring, and extractor exports stay in sync.

### Patch Changes

- 699a482: Create append-only contract documentation and release metadata for the Kibi briefing schema-2.0 session-delta migration. This update introduces high-fidelity change tracking anchored to the session start, prioritized change narratives for MCP-cited entities, and deterministic filename-based brief selection for VS Code.
- efdacbc: Session-local baseline counts, semantic content-hash dedupe, compact promptBlock fallback, richer envelope fields, and VS Code popup-first UX. The OpenCode plugin now scopes audit deltas to the current session instead of cumulative branch totals, deduplicates briefs by normalized visible-content hash rather than briefId, and surfaces constraints, regression risks, and missing evidence in the envelope. The MCP server gracefully degrades the prompt block with compact truncation instead of returning empty content when over budget.
- Updated dependencies [b9ef9a2]
- Updated dependencies [7ed9f0c]
- Updated dependencies [a1a198b]
- Updated dependencies [699a482]
- Updated dependencies [736f675]
  - kibi-cli@0.7.0
  - kibi-core@0.5.2

## 0.10.0

### Minor Changes

- 2bd0804: Kibi can now generate citation-backed start-task briefings through MCP with `kb_briefing_generate`, making it easier for agents to begin risky work from source-linked project context.

  OpenCode now surfaces that workflow through `/brief-kibi`, so teams can trigger the same Kibi briefing path directly from the editor before acting.

## 0.9.0

### Minor Changes

- Kibi can now generate citation-backed start-task briefings through MCP with `kb_briefing_generate`, making it easier for agents to begin risky work from source-linked project context.

  OpenCode now surfaces that workflow through `/brief-kibi`, so teams can trigger the same Kibi briefing path directly from the editor before acting.

## 0.8.0

### Minor Changes

- 2066a48: Add init-kibi autopilot generation workflow
  - New MCP tool `kb_autopilot_generate` for read-only candidate generation
  - Activation-state classification and source discovery helpers
  - Deterministic candidate generation for Kibi docs and symbol manifests
  - Conservative generic markdown heuristics for ADR/REQ/FACT candidates
  - Dedupe logic and payoff summary reporting
  - Aligned OpenCode prompt guidance with activation workflow

### Patch Changes

- 4c1ae86: Fix `kb_autopilot_generate` workspace discovery so it respects env-provided workspace roots, excludes vendored markdown trees during generic scanning, and returns zero candidates for vendored-only temporary repos.
- Updated dependencies [2066a48]
  - kibi-cli@0.6.2

## 0.7.1

### Patch Changes

- 0ec1cb1: Realign release metadata with the traceability schema update so all publishable packages carry the same patch release notes.
- 4a74281: Enable `noUncheckedIndexedAccess` incrementally across the source packages and add explicit guards where CLI parsing and traceability helpers read indexed values.
- 3a11e57: Fix `kibi status` JSON serialization before first sync and add `kibi-mcp --help` output
- 0ec1cb1: Accept `sourceFile` as an optional entity property during `kb_upsert`.
  - Allows symbol (and other) entities to include `sourceFile` in `properties` without triggering JSON schema validation errors.
  - Adds `sourceFile` to the JSON entity schema and the Prolog entity schema.
  - Adds regression test for symbol upsert with `sourceFile`.

  Fixes #114.

- de5dbaf: Enable `exactOptionalPropertyTypes` across source packages and tighten optional property handling in exported type surfaces.
- Updated dependencies [0ec1cb1]
- Updated dependencies [4a74281]
- Updated dependencies [0ec1cb1]
- Updated dependencies [0ec1cb1]
- Updated dependencies [0ec1cb1]
- Updated dependencies [3a11e57]
- Updated dependencies [0ec1cb1]
- Updated dependencies [de5dbaf]
  - kibi-core@0.5.1
  - kibi-cli@0.6.1

## 0.7.0

### Minor Changes

- Prepare fresh minor release line for schema and traceability alignment

  This release includes the completed traceability schema realignment work,
  ensuring proper symbol-to-requirement linking, staged traceability checks,
  and the updated release automation model.

### Patch Changes

- Updated dependencies
  - kibi-core@0.5.0
  - kibi-cli@0.6.0

## 0.6.1

### Patch Changes

- 6cdf9f5: Realign release metadata with the traceability schema update so all publishable packages carry the same patch release notes.
- 7111197: Accept `sourceFile` as an optional entity property during `kb_upsert`.
  - Allows symbol (and other) entities to include `sourceFile` in `properties` without triggering JSON schema validation errors.
  - Adds `sourceFile` to the JSON entity schema and the Prolog entity schema.
  - Adds regression test for symbol upsert with `sourceFile`.

  Fixes #114.

- Updated dependencies [6cdf9f5]
- Updated dependencies [efc7fd7]
- Updated dependencies [d344f57]
- Updated dependencies [2994632]
- Updated dependencies [7111197]
  - kibi-core@0.4.1
  - kibi-cli@0.5.1

## 0.6.0

### Minor Changes

- 0c2c1e7: feat(traceability): document comment-free test workflow with validation parity
  - Add relationship-first traceability guidance: prefer split semantics with `implements` for production ownership, `covered_by` for production coverage, and `executable_for` plus `verified_by`/`validates` for test identity and verification instead of relying only on inline `// implements REQ-xxx` comments
  - Document staged symbol traceability enforcement with both workflow paths: relationship-based (preferred) and comment-based (optional/backward-compatible)
  - Synchronize guidance across AGENTS.md, CLI reference, and LLM rules with the implemented policy
  - Staged enforcement now supports explicit KB relationships in addition to inline comments
  - Document scope boundary: automatic extraction of framework-specific `test()` or `it()` callbacks is out of scope for staged check

### Patch Changes

- Updated dependencies [0c2c1e7]
  - kibi-core@0.4.0
  - kibi-cli@0.5.0

## 0.5.2

### Patch Changes

- 3388cf3: Add CI-only diagnostic logging for symbol coordinate refresh to help isolate the refreshCoordinatesForSymbolId coverage failure on GitHub Actions.
- 9137133: Replace mock.module-based symbol refresh mocking in MCP upsert tests with a test seam to prevent cross-file leakages under coverage.
- 49fcad9: Harden OpenCode smart enforcement with posture-aware guidance, deterministic risk routing, structured observability, and an explicit advisory-vs-hook boundary.
  - `kibi-opencode`: adds repo-posture detection, risky-edit classification, smart-enforcement cache/config, posture-aware prompt injection, effective-mode gating, single-block prompt budget, prompt-visible completion reminders, runtime maintenance overlay, selective event routing, and structured smart-enforcement logs.
  - `kibi-cli`: documents and tests hooks as the hard enforcement boundary while preserving branch/post-merge refresh behavior.
  - `kibi-mcp`: enriches diagnostic usage fields so rollout telemetry remains queryable without changing the public MCP surface.

- Updated dependencies [3388cf3]
- Updated dependencies [49fcad9]
  - kibi-cli@0.4.3

## 0.5.1

### Patch Changes

- c0d09e0: Add comprehensive `kb_upsert` unit coverage for validation, encoding, transaction failure handling, and symbol coordinate refresh paths.
- Updated dependencies [7309d18]
  - kibi-cli@0.4.2

## 0.5.0

### Minor Changes

- 7bd2adf: Add typed fact schema, semantic contradiction model, and discovery bundle tools.
  - **Typed facts**: New `fact_kind` field (subject, property_value, observation, meta) with schema validation, preserved through CLI/MCP sync and query round-trips.
  - **Discovery bundle**: `kb_search`, `kb_find_gaps`, `kb_coverage`, `kb_graph` tools across MCP and CLI. Richer `kb_check` summaries and improved diagnostic usage logging.
  - **Agent guidance**: Updated to prefer discovery-first workflows (`kb_search` → `kb_query`), MCP-only policy aligned with ADR-016 thin-bridge architecture.
  - **Strict-fact validation**: Append-only requirement supersession and migration guidance for strict fact adoption.

### Patch Changes

- 7bd2adf: Bug fixes and Node.js v24 compatibility.
  - **Node 24**: Replace deprecated `import ... assert` with `import ... with` per TC39 Import Attributes proposal.
  - **Core**: Use `member/2` instead of `memberchk/2` in `relationship_allowed`; make `status_meta_dict` resilient to non-standard KB paths.
  - **CLI**: Fix staged traceability check to resolve symbol IDs from `symbols.yaml` using both `sourceFile` and legacy `source` fields.
  - **MCP**: Replace `escapeQuotes` with `toPrologString` for safe Prolog string encoding.
  - **Persistence**: Remove duplicate `ATOM_FIELDS`, add `value_int` integer guard, use `toPrologString` for safe escaping.
  - **Check**: Replace fragile regex violation parsers with `parseViolationRows` from codec.
  - **Tests**: Isolate workspace test from rogue `/tmp/.git`, add 30s timeout to `beforeAll` hooks to prevent flaky timeouts.

- 7bd2adf: Internal code quality improvements and refactoring.
  - Deduplicate `splitTopLevel` into single canonical function in `codec.ts`.
  - Deduplicate `Violation`, `ChecksConfig`, and rule definitions between CLI and MCP.
  - Extract `safeCleanupProlog` helper to eliminate duplicated teardown patterns.
  - Replace `process.exit()` with return values in CLI command handlers.
  - Remove dead code (`target-resolver.ts`), annotate empty catch blocks, remove unreachable code paths.
  - Add `toPrologString` helper, `parseViolationRows`, export `splitTopLevelGeneral` from codec.
  - Clean narration comments across all packages.

- 30e5f68: Clarified entity modeling guidance across documentation, especially distinguishing `flag` (runtime/config gate) from `fact` (bug/workaround records). Aligned MCP runtime self-documentation with canonical guidance.
- 12f8293: Fix MCP discovery and checks module resolution for installed package layouts

  Unify `resolveCorePlPath()` to derive peer Prolog modules (discovery.pl, checks.pl)
  from `path.dirname(resolveKbPlPath())` instead of using an independent `require.resolve()`
  call that can resolve to a different physical `kibi-core` tree in nested `node_modules`
  layouts. This fixes `kb_graph`, `kb_coverage`, and `kb_find_gaps` failing with
  `discovery.pl` module-load errors when npm hoists packages into separate trees.

- Updated dependencies [7bd2adf]
- Updated dependencies [7bd2adf]
- Updated dependencies [7bd2adf]
  - kibi-core@0.3.0
  - kibi-cli@0.4.0

## 0.3.3

### Patch Changes

- Fix `--diagnostic-mode` support and server version reporting (fixes #97)
  - `--diagnostic-mode` now properly enables diagnostic logging to `.kb/usage.log`
  - Server version now dynamically reads from `package.json` instead of hardcoded value
  - Added usage logging with tool call telemetry (timestamp, duration, status, branch, prolog PID)
  - Fixed version drift: server now reports `0.3.2` matching the package version
  - Added source-level implementation in `src/` ensuring published package behavior matches source

## 0.3.2

### Patch Changes

- Fix `--diagnostic-mode` support: the flag now properly enables diagnostic logging to `.kb/usage.log`. Previously the flag was parsed but not implemented in the published package. Also fixes server version reporting to dynamically read from `package.json` instead of hardcoded `0.2.1`.
- bc020dd: Generate unit-test LCOV coverage in CI, upload it to Codecov using the repository's CODECOV_TOKEN secret, and add a README coverage badge alongside the main CI status badge.
- Updated dependencies [bc020dd]
- Updated dependencies [e61aa15]
- Updated dependencies [6e9e15c]
  - kibi-cli@0.2.7

## 0.3.1

### Patch Changes

- 5188a8f: Fix `kb_upsert` status validation so documented entity-specific lifecycle values like `open`, `passing`, and `accepted` are accepted again. The MCP tool schema now avoids advertising a stale fixed status enum, and the shared entity schema accepts both documented statuses and legacy compatibility values.
- 715c28a: Fix MCP write and validation consistency by making `kb_upsert` atomic across entity and relationship assertions, and aligning `kb_check` with the full aggregated rule set plus `.kb/config.json` check settings. This prevents partial writes on failed relationship links and keeps MCP traceability checks consistent with CLI expectations.
- Fix `kibi sync` false dangling-relationship warnings by validating relationship shards after entity IDs are loaded, repair sync cache `seenAt` timestamps so invalid cache entries trigger a safe re-import instead of silently skipping files, and harden KB persistence so read-only query/check flows no longer rewrite live RDF snapshots.
- 5188a8f: Remove unused internal MCP tool modules that are no longer part of the supported four-tool public surface. This reduces dead code and makes unit coverage reflect the live server behavior more accurately.
- Updated dependencies [4e05344]
- Updated dependencies [5188a8f]
- Updated dependencies
  - kibi-core@0.1.10
  - kibi-cli@0.2.6

## 0.3.0

### Minor Changes

- 582bede: Add `init-kibi` MCP prompt for retroactive repository bootstrapping. Update existing prompts with telemetry-driven best practices. Refresh tool descriptions with safety-focused guidance.

### Patch Changes

- Updated dependencies [29de3fa]
- Updated dependencies [0b11a77]
  - kibi-core@0.1.9
  - kibi-cli@0.2.5

## 0.2.4

### Patch Changes

- Fix MCP query consistency after upsert by normalizing source lookups and stabilizing tag filtering/dedup behavior.

  This resolves inconsistent `kb_query` results across `sourceFile` and `tags` filters and prevents duplicate entities when multiple tags match.

- Updated dependencies
  - kibi-core@0.1.8

## 0.2.3

### Patch Changes

- Fix `kb_query` behavior for `{ id, type }` lookups so missing entities return an empty result instead of a `Query failed` execution error.

  Add regression coverage to validate `delete -> query(id+type)` consistency in persistent MCP sessions.

## 0.2.2

### Patch Changes

- Fix stale read behavior in interactive MCP sessions by invalidating cached Prolog query results after successful write operations.

  Add a persistent-session regression test that verifies create/read/update/read and delete/read consistency in one MCP process.

- Updated dependencies
  - kibi-cli@0.2.3

## 0.2.1

### Patch Changes

- 82b9742: Fix issue #53 npm consumer regressions
  - Fixed Prolog lifecycle bug where repeated kb_attach in same process failed with "No permission to modify static procedure 'kb:entity/4'"
  - Added rdf_unload_graph to kb_detach to prevent RDF graph duplication on reattach
  - Fixed MCP symbols manifest resolution to honor paths.symbols configuration (matching CLI behavior)
  - Added comprehensive regression tests for attach/detach lifecycle and symbols precedence
  - Added packed tarball E2E regression tests covering installed package behavior

- Updated dependencies [82b9742]
  - kibi-core@0.1.7
  - kibi-cli@0.2.2

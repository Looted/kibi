# kibi-runtime

## 2.36.0

### Minor Changes

- 5dcfbff: **An approved plan is applied by its hash, and a firm requirement's statement is not rewritten without the person.** `kb_compile_intent` and the grounding plan `kb_suggest_predicates` returns now keep each plan they compile under `.kb/recovery/compile-plans/` (derived data, never committed) for seven days, and `kb_apply_plan` accepts `{ approvedPlanHash }` alone: it loads the kept plan with that hash and applies it through the same checks as before, including the live snapshot checks. A ready compile result carries `nextActions[0]` as exactly that short call. A plan body passed with the hash still has to match it, and an unknown or expired hash fails with a message that names the fix (compile again). Before, the whole plan had to be copied back into `kb_apply_plan`, and a plan that was retyped or trimmed failed its hash.

  A `kb_compile_intent` update that would change the statement of a current firm requirement (one the person set, authored `firmness: firm` or read as firm from its origin) now returns status `needs_review`, never `ready`. `contradictionAnalysis` is `unresolved` with the reason `firm_requirement_change` naming the requirement, and the diagnostics ask the agent to show the person the current and the new statement and to supersede only with their agreement. `kb_apply_plan` refuses a `needs_review` plan. Before, such an update came back ready with `no_conflict` and rewrote the firm rule.

  Technical summary: `plan-store.ts` writes and reads the kept plans; `executeApplyPlan` and `preflightApplyPlan` resolve a hash-only call to the stored plan before dispatch, and `compilePlanHash` leaves `nextActions` and `capabilityPlugins` out of the hashed body. `executeCompileIntent` reads the firm requirement's statement as the firm-edit gate does and compares it with the intent.

- 96c40df: **A search that names code is searched with that code's file.** When a `kb_search` question names a symbol the knowledge base records (`fixtureFamily`, `fixtureFamily()`, a backticked name) or a repository-relative file path that a recorded symbol lives in, and passes no `sourceLocations`, Kibi now searches with those files as `sourceLocations`. The requirements linked to that code gain the file as evidence (their reasons read `linked to <file>`) and are named in `answer.governing[]` when the question's other words match them too; a question that otherwise matches nothing stays a weak search and names no governing requirement, because the anchor is the file and not the symbol, so every requirement linked to the file ranks alike. `queryAnalysis.inferredSourceLocations` lists each file with the symbol or path that named it, over MCP and the CLI route alike. Only exact names match; a symbol name that lives in several files is left out and listed in `queryAnalysis.ambiguousSymbols`, unless the question also names one of its files. A weak or abstained search whose question names known code now puts a `kb_query` of that file (or, for an ambiguous name, a `kb_search` with its files as `sourceLocations`) first among its next actions, ahead of listing the requirement titles. Before, the question was ranked by its words alone, and the file's requirements counted as evidence only after the file was passed as `sourceLocations`.

  Technical summary: `inferSourceAnchors` in `cli/src/search-anchors.ts` resolves code-shaped names (calls, backticked spans, camelCase, snake_case or dotted identifiers) and `questionPaths` against the `symbol` entities of the decision corpus; `executeSearch` passes the result on as `sourceLocations` for the decision search and the typed intent search.

- 6dd7f29: **Skills cover conditions, reading search results and replacing firm rules.** The `kibi-usage` and `kibi-decisions` skills and the session brief now cover the steps that went wrong most often in benchmark runs. A condition the person puts on a rule ("for now", "until ...", "since nobody ...") goes in `restsOn` on the same `kb_record`, in their words, and a task that touches the condition of a governing rule's `rests on` raises it before changing code. They say where the rule is in a search result (`data.answer.governing[]`: `id`, `statement`, `why.text`, `restsOn`, `firmness`), to read those fields whole over MCP and CLI JSON, and to search again with the task's own terms, or raise `limit` or pass `offset`, when the result is truncated and no returned rule covers them. Hook rows are the rules of the code in view: a rule governs a request only if its statement covers the behaviour asked for. `kibi-decisions` gives one working recipe with exact payloads for replacing a firm rule (one `kb_upsert` of the new requirement with `origin.ref`, the `supersedes` link and `## Why this changed`, then closing the old one; not `kb_record` first, which writes a firm requirement the next write cannot change) and the error a firm requirement's `kb_upsert` returns without `origin.ref`. At level `remember` the skills ask only for the steps a result's `nextActions` lists and `kb_model` only when listed. They close with `kb_check` with `changed: true`, fix every blocking finding on what the agent wrote (including ones its own write introduced) and re-run until `commitAllowed` is true; `kb_check` with `rules` is a probe, not the closing check. A rule that shows `restsOn` is raised before changing code unless the person's message is the one changing that rule. The session brief, and so the managed section of `AGENTS.md`, gains three short lines for the first three points.

### Patch Changes

- 066ac02: **Rows show the assumption a rule rests on, not the story around it.** Search cards, `kb_query` rows and the read, search and session hooks now pick the `rests_on` entries that carry a condition or stopgap ("for now", "since nobody uses", "until") before the narrative ones, skip an entry that only repeats the requirement's reason, and never cut one mid-clause: an entry of 220 characters or fewer is shown whole, a longer one is cut at a sentence or clause boundary, and a short budget shows fewer entries whole rather than more cut ones. Before, the first two entries were cut to 160 characters from the front, so a long backstory could push out the line that says the rule holds only for now.

  Technical summary: `chooseAssumptions` and `clipClause` in `agent-core/src/assumption-text.ts` (also home of the stopgap cue words and `stopgapSentences`, which the upsert notes now import) are used by `describeAssumptions` and `formatCardLine`.

  The clause that carries the condition ("nobody", "no one", "only", "for now", "until", "as long as", "assume", "while") is no longer clipped away when an entry is longer than the row's room: the cue clauses are kept whole, other clauses are dropped with an ellipsis only where something was removed, and a row drops `+N more` and shortens its reason before it shortens the condition.

- b0b6f6c: **Refused `kibi branch restore` and `kibi branch migrate` calls are typed rejections.** An invalid branch name, an existing target store, a missing quarantined or legacy store, a store identity that does not match, a `--to` that is not the active branch, an unsupported migration and a missing or wrong approval hash keep their messages and now carry the codes `INVALID_BRANCH_NAME`, `BRANCH_STORE_EXISTS`, `BRANCH_STORE_NOT_FOUND`, `BRANCH_IDENTITY_MISMATCH`, `BRANCH_MIGRATION_UNSUPPORTED` and `BRANCH_MIGRATION_APPROVAL`. Anonymous telemetry counts them as `rejected` answers instead of crashes.
- 4d6ac5f: **`kibi branch restore` brings back stores `kibi gc` quarantined from the old layout.** A legacy literal-named store that `kibi gc --force` quarantined is restored to its legacy path when its quarantine record names that path for the requested `--branch`, and the command prints the `kibi branch migrate` preview to run next. A quarantined store with no identity manifest and no such record is refused with `BRANCH_IDENTITY_MISMATCH`, and an occupied legacy path with `BRANCH_STORE_EXISTS`. Restoring a store that has an identity manifest is unchanged.
- eb82be7: **A cut `kb_check` result with `changed: true` keeps the findings its review plan answers.** When the result was cut to its size budget, the plan listed the reviews to write but the blocking `firm_edit_unreviewed` findings, the only place that shows the requirement's statement and its version, could be left out behind other blocking findings, and paging did not reach them. With a plan in the result, those findings now come first in their list.

  Technical summary: `fitChangedCheckToBudget` orders `firm_edit_unreviewed` ahead of the other blocking entries of `diagnostics` and `qualityDiagnostics` when `firmEditReviewPlan` is present.

- eb82be7: **`kb_check` with `changed: true` reports a refusal as a refusal.** Outside a Git repository, or with a path that is outside the workspace or neither in the working tree nor tracked, the result carried `OPERATION_FAILED` with `retryable: true`, so an agent ran the same call again. It now carries `GIT_REQUIRED` or `VALIDATION_FAILED` with `retryable: false`, and `kibi check --changed` prints `Error [VALIDATION_FAILED]: ...` for a path it cannot judge, as it already did `Error [GIT_REQUIRED]: ...` outside Git.

  Technical summary: the changed-check runner turns the child's `Error [CODE]` line into a `GitRequired` or `InputError`, `executeCheck` lets those two through for `changed: true` instead of wrapping them in "Check execution failed", and `runChangedCheck` prints the code of an `InputError` from `withChangedIndex`.

- b0b6f6c: **A failed index of the working tree's changes keeps Git's error.** When `kibi check --staged` or another command cannot build the index of the working tree's changes, the failure now carries Git's own error as its cause, so crash reports name the real error class and Kibi stack frame instead of the wrapper.
- b2d6e8a: **`kb_check` and `kibi check --staged` warn about a firm requirement that records no reason.** When the code a check covers implements a current firm requirement whose document records no reason, the check now adds a warning that names it and asks for the person's reason in their words, or a note that they gave none, with the `kb_upsert` that records it (`why`, and the person's words as `approval_ref`). The warning asks the person first; `why: "Reason not stated"` with their words as `approval_ref` is the note that they gave none, and it ends the warning. On a stored firm requirement, a `why: "Reason not stated"` that cites no words of theirs (no `approval_ref`, no new `origin.ref`) is refused, so an agent cannot silence the warning without asking. The "Reason not stated" placeholder that an import writes counts only once the person's words are cited as `approval_ref`; until then the requirement still warns. The warning never blocks the commit or changes the exit code. At most five requirements are listed, then one warning counts the rest. A `kb_check` with `changed: true` also lists each ready `kb_upsert` in `nextActions`, not required.

  Technical summary: `createFirmEditGateDiagnostics` emits `firm_reason_missing` (severity warning, not blocking) in both the staged gate and the impact analyzer; `requirementReasonState` (agent-core) reads whether a requirement document records a reason, a "Reason not stated" note or nothing, and `why` summaries carry `gaveNone` for the note. An `origin.kind: import` requirement whose only reason is the placeholder and that has no `approval_ref` reads as no recorded reason.

- da43f51: **`kibi check --changed` is faster on large knowledge bases.** The staged symbol rules no longer load every symbol record of the project into their scratch store, only the symbols the change touches (and what they link to), the evidence floor skips copying the store when none of the changed requirements can be in it, and a YAML document that several rules read is parsed once. On Kibi's own knowledge base (about 4,500 symbols, 4-core Linux machine), a check after adding a firm-edit receipt went from 19.2 s to 13.4 s and a check after a code edit from 20–26 s to 17–20 s. Findings are unchanged: the output is byte-identical to before.

  The scratch store for the staged symbol rules starts with every entity that is not a symbol and takes the changed symbols once the check knows them (`symbolProjection`); no rule walks from one symbol to another, and symbols named by another entity's relationship, or by a projected symbol's own, are always included. The first projection into a fresh store no longer retracts relationships that cannot exist. The evidence floor copies the synced store only when `sync-cache.json` names a document for a changed requirement, a pending source exists, the change deletes or renames an entity document, or the cache cannot be read. `loadYamlMemo` memoizes parses of texts over 2 KB by content, bounded to 32 MB of source text, and hands each caller its own copy.

- c570eb4: **kibi check fits its result on large knowledge bases and working trees.** A `kb_check` with `changed: true` (and a check scoped to many source files) on a project with many findings no longer finishes the whole check and then refuses its result with `RESULT_TOO_LARGE`. It returns a result within the size budget, with the blocking findings first, the count of what was left out, a `RESULT_TRUNCATED` notice and a next action that pages on. The commit gate that `changed: true` starts no longer records a second telemetry event of its own, so one run records one outcome.

  The changed check returned the commit gate's findings whole (the gate lists every finding, and each quality diagnostic can name every changed file), and the shared fitter has no cut for a `fitted` operation, so only the ceiling applied. `kb_check` now cuts that result itself: `violations` are listed from `offset` (the same paging as a rule selection) and the rest are counted by rule in `truncation.omittedByRule`, then `qualityDiagnostics`, `ownerFindings`, `diagnostics` and `staged.files` are listed blocking entries first, each cut list reports `returned` and `total` in `truncation.lists`, a single blocking entry larger than its share is cut to it, and `staged.diagnostics` (a repeat of `diagnostics`) is left out of a cut result. A check with `sourceFiles` keeps its impact lists (`impactDiagnostics`, `linkedEntities`, `extractedSymbols`, `nextActions`, `sourceFiles`) to two fifths of the budget, blocking impact diagnostics first, so many changed files cannot push it over the ceiling or crowd out the blocking findings. The gate child process now runs with `KIBI_TELEMETRY=0`, because the process that started it records the operation.

- cba465a: **One ready review input for every unreviewed firm edit.** `kb_check` with `changed: true` (and `kibi check --staged --format json`) now carries a top-level `firmEditReviewPlan`: a single `kb_review_firm_edit` input covering every firm edit no review covers, with `note` and `statementVersion` left blank for you to fill after reading the code against the statement. A requirement whose review recorded that the change breaks the rule is never in it, so a recorded `changes` verdict cannot be overwritten by a `keeps`, and a cut result keeps it whole.

  Technical summary: `firmEditReviewPlan` in `firm-edit-gate.ts` merges the `reviewInput` of the `firm_edit_unreviewed` findings (and sets `staged: true` when any needs the staged code); `printStagedResult` prints it and `changedCheckContent` passes it through `fitChangedCheckToBudget`, which counts it in the base it never cuts.

- 65f89bd: **`kb_check` answers a repeated call 20 to 25% faster.** On an onboarded 180-requirement KB (a 2,500-file TypeScript repository, project level `remember`, MCP over stdio) an unscoped `kb_check` after the first one took 1.20 s before and 0.89 s now (median of 3), and a `sourceFiles` check 1.04 s before and 0.83 s now; the first call of a session, which parses the repository's sources, went from 2.73 s to 2.27 s. The findings, quality diagnostics and plan are byte-identical.

  Three pieces of work are no longer repeated. The check read and hashed every file of the working tree twice per call (once for the proof snapshot, once for the status plan); it now reads them once. At the `remember` level the check computed the coverage-depth review of every requirement, queried the proof receipts for it and then dropped the findings; it now leaves them out (a check with `maxDiagnostics` still computes them, because the cap counts them, and at the `test` level they are listed as before). The subject-duplicate rule compared every pair of subjects by tokenizing both again; each subject is now tokenized once, which saves about 95 ms per call on that KB.

  Technical summary: `withCallScopedSnapshot` (new, `operations/call-scoped-snapshot.ts`) memoizes `context.git.workspaceSnapshot` per workspace root for one `executeCheck` and forgets a failed read; `collectFullKbQualityDiagnostics` takes `omitCoverageDepth`, which `executeCheck` sets at the `remember` level and which is ignored when `maxDiagnostics` is set; `subjectDuplicatePairs` derives a profile (key words, segments, compared words) per subject and `subjectSimilarity` answers through the same profile function. `kb_check` with `changed: true` is unchanged.

- 44e0874: **Crash reports keep their fingerprint under the @getkibi scope.** Anonymous crash reports from an installed release name the Kibi file and function where the crash happened again, so the same crash groups into one report across the package rename. Frames under `node_modules/@getkibi/<name>/` now report under the same `kibi-<name>` label as source checkouts and the legacy unscoped `node_modules/kibi-<name>/` shims, on POSIX and Windows paths alike. Before this, every crash from an installed `@getkibi` package was reported without a frame or fingerprint.
- e4e1520: **Removing a relationship that does not exist says so.** The refusal reads "Relationship does not exist" instead of "Failed to inspect … Query failed".
- dd19141: **Downstream requirement rows are shown only when they relate to the code in view.** When a read or an edit names the firm requirements of code that imports the file, a requirement now has to share at least one meaningful word with the symbols in view (and, for an edit, the file name). Before, the free row slots were filled with whatever else the importers implemented, so editing a repository file listed unrelated tag, search and sort rules. When the code in view has no words at all, nothing is filtered.

  Technical summary: `downstreamFirmRequirements` in `agent-core/src/downstream-consumers.ts` drops candidates and importer files whose shared-term score is zero unless the view has no terms.

- 092045a: **`kibi engine stop` and `kibi sync` no longer fail on an engine that is gone or only slow.** When the engine had already exited and left its pid file or socket behind, a stop waited five seconds and failed; those files are now cleared at once. An engine that is still saving a large store keeps being waited for (up to a minute) while it shows progress. A stop that really times out, or an engine another Kibi install keeps restarting on a different version, now ends with `ENGINE_STOP_TIMEOUT` or `ENGINE_RUNTIME_MISMATCH` and says which process to end or to update, instead of an unexplained exception. `kibi sync` replaces a mismatched engine up to three times before it gives up.
- 4429e3a: **A requirement that leaves something out of its rule now gets a required step asking for the person's reason.** When `kb_record` or `kb_upsert` writes a statement with a sentence such as "existing bins are left untouched", "except …", "apart from …", "other than …", "excluding …", "does not apply to …" or "leave … as it is", and the requirement's `rests_on` holds nothing the person said about it, the result carries a required `kb_upsert` next action that quotes that sentence and asks for their reason for leaving it out (how many, whose, for how long, who handles it), to be recorded in `rests_on` in their words. A `rests_on` entry counts only when it occurs in the words cited in `origin.ref` and shares at least two meaningful words with the sentence; a fact the agent read in the code does not. A write that sets neither the statement nor `rests_on`, and a requirement the agent chose itself, are not asked. The `kibi-usage` skill now says an exception's reason belongs in `restsOn`.
- 4973d20: **The firm-edit note states the history of the edited lines when its requirement is not in doubt, asks the agent to check with the person first, and `holds` there needs the person's reply to that question.** When the edited code last changed before a firm requirement was recorded and nothing has touched the file since, the note says so.

  After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the commit that introduced the current behaviour of the edited symbol's lines (short id, subject and date; the file's commits when the lines are unknown) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line says the current behaviour predates the record and was made by that commit, and that before any edit that changes it the agent must ask the person, naming the commit and what it does; the request that prompted the edit does not settle it. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.

  `kb_review_firm_edit` now refuses a `holds` review in that case unless it carries `conflictQuestion`, the exact question put to the person, which must name the commit the note gave (the commit for the edited lines, or the file's last commit when the lines have no history), and `requestQuote` is the person's reply to it: a missing question, a question that does not name the commit, an empty reply, or a reply that is the question or part of it is refused, with a message telling the agent to ask the person, naming the commit and what it does. The request that prompted the edit no longer counts as the person's words there. The question is stored beside the reply in the confirmed contradiction. Where the code changed after the requirement was recorded, or Git has no history for the file, `holds` is unchanged. The tool schema, the `kibi review-firm-edit` input, the history line and the decisions skill name the new field.

  That commit is chosen among the newest twenty that touched the lines: commits that only reformat (the same lines once whitespace, quote style, trailing commas and semicolons are ignored, a reordering, or comments only) are skipped, and the newest remaining one whose changed lines share a term with the requirement's statement is cited, else the newest remaining one, else the last commit. When the last commit that touched the lines is a different one, the line adds `(last touched by <id> "<subject>", formatting or another change)`, and a `holds` question must name one of those two commits.

  `kb_review_firm_edit` looks the edited symbol up in HEAD before it reads that history: the lines of the working tree are not the lines Git follows, so an edit that added or removed lines above or inside the symbol made the check read other code, and it named a different commit from the note. A `holds` question that names the commit the note cited is accepted again; the refusal names only the commits of the symbol's lines, and the file's commits only when the lines have no history.

  That lookup also finds a module-private top-level function, class or `const`/`let` binding in HEAD's text, and failing that uses the span the knowledge index stores for the symbol, so a symbol that is not exported no longer falls back to the file's commits.

  The same lookup runs when the review is sent before any edit, so a module-private function whose file equals HEAD is judged by its own lines too.

- 320e868: **`kb_review_firm_edit` asks first for the reason a firm requirement lacks.** When a review covers a firm requirement that records no reason, the result now opens with a line naming it and asking the agent to record the reason the person gave as `why`, in their words, or to say they gave none. The same ask is the first of `nextActions`: one ready `kb_upsert` per such requirement, with placeholders for the reason and for the person's words that `approval_ref` cites. Requirements that record a reason add nothing.

  Technical summary: `missingReasonSteps` (cli) reads each reviewed requirement's recorded reason and builds the text and steps; `recordReasonStep` and two placeholders are new in `reason-text.ts` (agent-core).

- 4dc2160: **The first write's fields are in the first message.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now give the input of `kb_record` and of a new requirement's `kb_upsert` in one line each, so an agent that sees tools by name only no longer has to load a skill (or fail a call) to learn the shape. Run `kibi init` again to refresh the AGENTS.md section.

  Technical summary: `operationInputShapeLines` (`cli/src/public/operations/input-shapes.ts`, exported through `@getkibi/runtime`) renders both lines from the operation specs' `businessInputSchema`, so a field added to or removed from the schema changes the line (a pick that names a field the schema lacks throws). `serverInstructions` appends the lines after the tool overview, and `agentInstructionsFor` writes them as `- Input:` bullets after the rules. The session brief is unchanged: at 899 characters it is at its 900-character cap.

- 5b46a2e: **The first message gives `kb_upsert`'s relationship fields too.** The MCP server's instructions and the Kibi section `kibi init` writes into AGENTS.md now carry a third input line, `kb_upsert {type, id, properties, relationships: [{from, to, type: ...}]}` (the entity write that carries the links), so an agent that sees tools by name only knows which fields a relationship takes and which types exist before its first link. Run `kibi init` again to refresh the AGENTS.md section.

  Technical summary: `operationInputShapeLines` renders the line from the `relationships` item of kb_upsert's `businessInputSchema` (a field the schema lacks throws, as for the other two lines); `serverInstructions` and `agentInstructionsFor` already print every line it returns.

- ac85dc5: **Read and search hooks name the rules of code the lines in view call.** A handler that calls a function a requirement is linked to now gets that requirement's row too, in the hooks of every host, even though the function is defined in another file.

  The row reads `- REQ-x: title — via assertWithinRefundQuota (quota.ts); why: <first sentence of the reason>`. It is shown once per session, within the same per-event row cap and the session's row cap as the other rows. A requirement linked only to a setting is named too when the code in view reads one of the setting's object keys (six characters or more) as an identifier or through a property chain such as `config.orders.limits.maxRefundsPerDay`; the row then reads `via maxRefundsPerDay (orders.ts)`. Hooks still never search the store by text: only names that equal an indexed symbol of another file count.

  Technical summary: `config-settings.ts` holds the configuration-file predicate and the setting-key reader that `kb_record` and `kb_upsert` share with the hooks; `resolveReadViews` scans the identifiers on the lines in view (the matched lines of a search, the range of a ranged read, or the whole file) and attaches the symbols with current requirements they name as `ReadView.called`; `readContext` adds their rows after the in-view and busy-file rows. Identifiers under four characters, symbols the viewed file defines, and names defined in more than one file are skipped, at most eight symbols are taken per file, and a file with no linked symbol of its own is now a view when it calls one. A search that qualifies too many requirements stays silent, called rows included.

  Called rows use a compact form so that they fit one event beside a long row of code in view: the firmness marker drops the doubt detail (`[firm, in doubt]`; the full text stays on the in-view rows and in `kb_query`), the title is short, and the reason is cut to an even share of what the event has left. A row that still does not fit is skipped and the next one is tried. They are tried setting keys the lines in view read first, then functions those lines call, then whole-file references; inside a group firm first, then the requirement whose title shares more words with the name, then the symbol shared by fewer requirements, then by id.

  A function counts only when the lines in view call it (`name(` or `.name(`), not when they merely mention it, and type shapes, schemas and names ending in `Schema`, `Type`, `Props` or `Dto` never name a row. A configuration object usually implements several unrelated requirements, so a setting key is attached to a requirement only when the two are each other's best match by shared name words (camelCase and snake_case split, plurals made singular, at least two words, ties kept): the key's best requirement, and the requirement's best of all the keys of its configuration object, whether the lines in view read them or not, on every path (ranged read, whole file, search matches). A requirement already shown for the code in view is not repeated as a called row.

- a0b75c3: **A busy file's requirement line keeps its guidance, and person-stated rules win ties.** When a file implements so many requirements that its id line exceeds the row budget, the line now drops trailing ids and shows `(+N more)` instead of cutting the "reading a line range narrows them to the code in view" suffix. In retrieval, a current, firm requirement or decision whose origin is a person wins an exact score tie against an imported or agent-captured one (it never outranks a better match).
- c5dff8e: **Every legacy branch-storage refusal names a command that works.** `kibi sync`, `init`, `branch ensure`, upsert, delete, `kb_apply_plan` and the CLI and MCP session notices told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses for lack of the approval hash. They now name the preview command and say to add `--apply --approval-hash <hash>`.

  **`kibi migrate --yes` on a legacy branch-storage layout names commands that work.** The refusal told the person to run `kibi branch migrate --from <old> --to <new> --apply`, which refuses in turn because it needs the approval hash of its preview. It now names the preview command, the `--apply --approval-hash <hash>` form, and the `kibi migrate` plan with `kibi migrate --apply-safe <hash>`, which moves the store, drops the old `.kb/` ignore line and migrates the schema in one step.

  Technical summary: `resolveMigrationBranch` in `cli/src/commands/migrate.ts` words the refusal for the same-identity legacy storage move; the other refusals are worded in `sync.ts`, `init.ts`, `branch.ts`, `operations/mutation`, `apply-plan.ts`, `cli-runtime.ts` and `mcp/src/runtime/mcp-runtime.ts`.

- 1dc3c5a: **The operation-access skill states the real MCP tool count.** The bundled `kibi-usage` reference said the MCP catalog has 18 tools; it has 20, and eight under the `core` profile. The skill's numbers and the `core` tool list now come from the tool registry when the skill is generated, so they cannot drift again.

  Technical summary: `scripts/generate-operation-access.ts` reads `MCP_TOOL_ORDER` and `DEFAULT_PROFILE_TOOLS` (now exported from `mcp/src/tools-config.ts`) instead of fixed text; the canonical skill and every mirror are regenerated.

- d53f8ba: **A firm requirement now comes with the other rules on its code path.** `kb_query`, `kb_search` (when its first result is a firm requirement) and `kb_review_firm_edit` list up to five other current requirements linked to the same code path, each with its reason, and ask that one question to the person name every one the change touches. Nothing is added when there are none.

  The code path is the file the firm requirement's symbols are in, plus the symbols its code calls and the settings it reads. The rows are ranked as the read hooks rank theirs, the listing stays within 1,500 characters, and the result carries it as `otherRules` plus an `ask_person` entry in `nextActions`. The session brief, the `kibi-usage` and `kibi-decisions` skills and the Antigravity rules say that a question names every recorded rule the change touches.

  Technical summary: `otherRulesOnCodePath` in `read-context.ts` reuses the whole-file and called-symbol candidates of the read rows; `readEntitySummary` takes `{ doubt: false }` to skip Git reads for the listed rows, and `workspaceKnowledgeIndex` shares the manifest index with `linkedCodeOf`. The envelope lifts `nextActions` of `kb_query` and `kb_review_firm_edit` as it does for `kb_search`.

  A requirement linked only to a setting the code reads counts too: a setting read by the firm requirement's own symbols is listed first (source `setting`), one read elsewhere in the same files comes after the rest. `kibi query <type> --id <id>` prints the same `otherRules` and `nextActions` as `kb_query`: as a JSON object with `entities`, `otherRules` and `nextActions` when there are other rules, a listing after the table otherwise.

- e4e1520: **`plannedFacts` keep their `document`.** `kb_upsert` and `kb_supersede` now write the `document` of each planned fact instead of dropping it.
- b0b6f6c: **`kibi query` failures say why in telemetry.** A `kibi query` with no type, `--source` or `--relationships`, or with an invalid type, now reports a `rejected` outcome with `MISSING_INPUT` or `VALIDATION_FAILED`. A failure while running the query reports its error code or class, so it no longer shows as an error with no category.
- 224c8d6: **Read rows carry their reason, and called rows count toward the row cap.** Every row a read or search hook shows now ends with `; why: <the sentence of the recorded reason that states its purpose>`, cut on a word boundary at about 120 characters (titles at about 60), so an agent sees why a rule exists and not only that it does. The purpose sentence is the first one that says what the rule is for ("is there to", "so that", "to bound", "to prevent" and the like), so a backstory that opens the reason is skipped, even when it fills the excerpt the summary keeps (the summary now carries the purpose sentence of the whole reason as `why.purpose`); without such a sentence it is the first one. A row without a recorded reason is unchanged.

  Rows for code the lines in view call, or for a setting they read, now count toward the same cap as the rows of the code in view: three rows per event, five for a whole file. They are chosen in this order: firm rows of the focused symbol, settings read on the lines in view, functions called on them, the other rows of the code in view; a whole-file read uses the same order, with every line in view. A called row names its file by base name (`via maxRefundsPerDay (billing.config.ts)`). The event limits rise from 700 to 1,000 characters (1,100 to 1,500 for a whole file) so three rows with reasons fit; the session's 10 rows and 2,300 characters are unchanged. A requirement the lines in view reach through a call or a setting is shown within the event limits even when the session's characters are spent, like a requirement of a symbol in view.

  Technical summary: `rowText` in `read-context.ts` builds the row with `cutWords` and the first sentence of the reason; `appendRows` replaces `appendCalledRows` and takes in-view and called candidates in one ordered list, sharing the event's remaining characters evenly among the rows still to come; `describeEntity` takes an optional title length.

- 066ac02: **A read row keeps its reason.** On the rows of the read and search hooks, each row's why now gets at least 120 characters (or its whole purpose sentence when that is shorter) before any optional part: a long title and the file path give way first, then the lowest-ranked row is left out of the event, so the top row is no longer cut to a fragment while a lower row keeps its full text. A reason is cut at a sentence or clause boundary where it has one. The limits of three rows per event, five for a whole file and 1,000 and 1,500 characters are unchanged.

  Technical summary: `rowText` in `read-context.ts` builds each row from its identity part, the reason's floor, its assumptions and then any extension of the reason, and returns nothing when the floor does not fit what is left of the event.

- bf0c5fd: **A doubt on a read row no longer crowds out the row's reason.** A firm requirement whose code changed after the change it records is still shown as in doubt on the rows of the read and search hooks, but in a short form that names the newest commit and up to three names its changed lines mention: `[firm, in doubt: 947338e9 changed assertWithinRefundQuota, countRefundsSent]`, at most 70 characters. Before, the full note (the commit subject, two changed lines, the instruction to check the code) could fill the event and push the reason off the row. A requirement the code contradicts reads `[firm, contradicted]`. The full note stays on `kb_query`, `kb_search`, `kb_check` and the firm-edit review.

  Technical summary: `describeCodeChangeShort` in `code-drift.ts` builds the short form; `describeEntity` takes a `shortDoubt` flag that the read rows set, and called rows use the same short form.

- 64a64a5: **A `why` or `dropsReason` sent inside `properties` of `kb_upsert` is refused as misplaced.** `kb_upsert` used to report such a reason as missing when it superseded a requirement (the reason was sent, only in the wrong place) and as an unknown property otherwise. The refusal now says that `why` and `dropsReason` belong at the top level of the input, not in `properties`, and shows the same input with the field moved. This check runs before the supersede-reason rule. `kb_record` reads the field from `properties` instead (see its own entry).
- 408262f: **`kb_record` reads the common near-miss shapes, and a rejected write says how to retry.** `kb_record` now accepts `code` as one object or as `"file#symbol"` or `"file:symbol"` strings (a code entry that names only a file is rejected with a placeholder listing the file's declarations, never linked to a declaration Kibi picked), `origin.ref` for `quote` and `rationale` for `why`, and ignores `type`, `title` and `tags`; the result shows `normalizedInput` and `aliasesApplied`. A statement a current requirement already has returns that requirement and writes nothing; what the call carried beyond it (a human `saidBy` or `quote`, another reason, code or a test not linked to it) is listed as `notRecorded`, with the `kb_upsert` that records it or the question for a firm change. A rejected `kb_record`, `kb_upsert` or `kb_review_firm_edit` lists every failing field and carries a retry input in `nextActions`, with a named placeholder for each value only the caller can give, and `kb_record` and `kb_upsert` return `nextActions` once instead of up to three times.

  Technical summary: `normalizeRecordInput` in `operations/mutation/record-input.ts` runs before validation on the MCP and CLI JSON routes through the new `inputRecovery` hook on `OperationSpec`; the advertised schema is unchanged apart from an optional `code[].symbol`. `RetryAction` rides on `InputError` and `KbRejection`. A `kb_record` that now returns `already_recorded` or is rejected for `saidBy` `user` without a `quote` used to write or fail later.

- a9318d0: **A requirement linked only to configuration names the code that reads it.** When `kb_record` or `kb_upsert` leaves a requirement linked only to symbols in configuration files, the result now lists the functions that read those settings and asks, in `warnings` and `nextActions`, that the one applying the rule be linked too.

  A configuration file is one whose name ends in the word `config`, `configuration`, `settings` or `conf` (`config.ts`, `billing.config.ts`, `db-config.ts`, `appSettings.ts`), one inside a directory named exactly `config`, `configs`, `configuration` or `settings` (`src/config/db.ts`), or an `.env`-style file; a name that only starts with the word, such as `config-links.ts` or `configParser.ts`, is code about configuration and does not count. For each linked configuration symbol, the readers are the functions of non-configuration, non-test source files that mention its name or, for an object literal, a property key of at least six characters; up to five are listed with their files. A requirement that is also linked to a symbol outside configuration files gets nothing added. The note is advice, so the action is not required, and the MCP tool descriptions are unchanged.

  Technical summary: `configurationOnlyNote` in `operations/mutation/config-links.ts` reads the requirement's implementing records from the symbols manifest, scans the files Git tracks (or the files on disk without Git) under a two-second, 4000-file limit, and `executeUpsertRequest` appends its note through `noteActions`; `isConfigurationFile`, `isTestFile` and `settingKeys` live in `@getkibi/agent-core/config-settings`, shared with the read hooks.

- e4e1520: **`kb_record` reads a reason sent inside `properties`.** `why` and `dropsReason` found in `properties` are moved to the top level and listed in `aliasesApplied`, instead of the record being refused as missing its reason. `kb_upsert` still refuses them as misplaced, and the "Corrected input" it shows is now the input as sent, with the field moved in the retry.
- d30e88f: **The `kb_record` line in the session instructions says what `test` takes.** `test` is shown as `TEST-id`, so an agent that never opens the full schema passes a TEST entity id instead of a file path. The gloss comes from the operation schema, and the field description says the same.
- d53f8ba: **Renaming code no longer puts a firm requirement in doubt.** A commit that only renames identifiers in the code that implements a firm requirement, such as a function, a constant or a helper it calls, is no longer shown as a reason to doubt the requirement. Earlier or later commits that do change the code still count.

  A rename counts as only a rename when the commit's changed lines in the implementing code are identical once each old name is written as its new name. A commit that renames and also changes anything else still puts the requirement in doubt.

  Technical summary: `codeChangedAfterRecord` in `code-drift.ts` reads the files the commit touched before and after it and pairs old and new names with `detectNameRenames`, which moved from the CLI's `traceability` folder to `@getkibi/agent-core/declaration-names` so the hooks and the symbol-link rename detection share it. Renames of declarations in other files the commit touches are paired too, so a call to a renamed helper is covered; `renameWords` writes all renames at once.

  A function that calls helpers renamed in the same commit is paired with its own new name as well, so renaming an outer function and the helpers it calls together is still only a rename.

- afe5e80: **A replaced requirement's reason is carried or dropped on the person's words.** `kb_upsert` and `kb_record` now refuse a requirement that supersedes another which records a reason unless the new reason holds the earlier one or `dropsReason` quotes the person's words (also cited in `origin.ref`) that end it; the refusal quotes the earlier reason whole and its retry is the call that carries it. `kb_record` takes `supersedes` and `dropsReason`. `kb_search` and `kb_query` show the earlier reasons beside a requirement that supersedes others, and say "reason not recorded" for one without. A hook that shows a firm requirement with no recorded reason asks the agent to record the person's reason, if they gave one.

  Technical summary: `supersede-reason.ts` (cli) holds the check; `reason-text.ts` (agent-core) holds the carry test, the `earlierReasonsText` rendering and the ask line used by `readContext`, `reasonLine` and `firmEditNotice`; `EntitySummary.earlierReasons`, `SearchAnswerRequirement.earlierReasons` and `notGoverning[].reason` are new fields.

- b0b6f6c: **Refused requirement models and fact links count as rejections, not crashes.** `kb_model_requirement` with no source, a partial claim, or an operator that does not fit its value, and a `constrains` or `requires_property` link to the wrong kind of fact, now fail as typed, non-retryable rejections (`VALIDATION_FAILED`, `INVALID_RELATIONSHIP`) with the same messages and the rule and field they broke. Anonymous telemetry records them with status `rejected` and that code instead of `error`.
- 1eed363: **Requirements record what they rest on.** A requirement can list the assumptions it depends on in `rests_on`, they carry over when it is superseded, and search and hooks show them. Run `kibi migrate` to move to KB schema 21.

  A requirement can now record what it rests on. `rests_on` (KB schema 21; `restsOn` in `kb_record`) lists each assumption in the words of whoever stated it, such as a stopgap ("only one warehouse ships orders for now"). Assumptions now survive a replacement: a requirement that supersedes others keeps their assumptions unless its write sets `rests_on`, and when such a write leaves one out, `kb_upsert` warns and names it. A reason that reads like a stopgap, written with nothing in `rests_on`, gets a note that the assumption belongs there.

  `kb_search` cards add a `rests on:` line for a current requirement, the search answer lists `restsOn` with each governing requirement, and the hooks' requirement rows name what a requirement rests on. A cut reason or decision excerpt now keeps its closing sentence after the opening sentences that fit, within the same limit, because a reason often ends on what it depends on.

  A commit that restates a requirement's statement now counts as the change the requirement records, so the requirement is no longer shown in doubt because of the commit that changed its code and restated it. The read hooks now head their rows "Kibi requirements linked to the code in view:" and remind once per session that these are the rules of the code in view, not every rule of the task.

  Run `kibi migrate` to move a knowledge base to schema 21; nothing is rewritten. Kibi releases before schema 21 drop `rests_on` when they rewrite a requirement, so everyone on a project needs this release or later.

- 637de1b: **`rests_on` can be cleared on an update.** Send `rests_on: []` when the person says none of a requirement's assumptions holds any more.

  A write can now send `rests_on: []` (`restsOn: []` in `kb_record`) when the person says none of a requirement's assumptions holds any more. On an update the empty list counts as setting `rests_on`: the stored list is removed from the requirement's file instead of being merged. A requirement that supersedes others still gets back each assumption of theirs that its `rests_on` leaves out, an empty list included, unless `origin.ref` quotes the person saying it no longer holds (see the replacing-requirement entry). A blank entry is still refused.

- 43f41d9: **A replacing requirement keeps what the replaced one rested on, even when it sends its own `rests_on`.** `kb_upsert` of a requirement that supersedes others now puts back every `rests_on` item (and stopgap sentence of the reason) that the written `rests_on` left out, and says so in the result's warnings and `nextActions`. An item is left out only when `origin.ref` quotes the person saying it no longer holds: a sentence with an ending cue such as "no longer", "gone", "deleted" or "removed" that shares at least two meaningful words with the item. Nothing is refused for this any more; a dry run shows the list that would be stored.

  **Search, query and the read hooks show what a closed requirement still rested on.** A current requirement that supersedes a closed one now also shows each item the closed one rested on that its own `rests_on` does not hold, as `still rested on by REQ-old (closed): "…"`: on `kb_search` cards and answers (`stillRestedOn`), in `kb_query` when it returns the requirement's own fields, and in the requirement rows of the read, search and session hooks.

- 9a71fdb: **The session brief and the Kibi skills tell an agent to record the condition itself in `restsOn`.** A rule a person makes conditional ("for now", "until ...", "since ...") now has its `restsOn` entry hold what must stay true for the rule to hold, in their words (for example "every customer has under 200 records"), not the cue words, which only show that a condition was stated. The `kibi-usage` and `kibi-decisions` skills, the session brief and the `rests_on` field descriptions say so.
- 8699549: **`kb_search` reads a file named by absolute path, or with backslashes, as the workspace's own file.** Agents get absolute paths from their read and edit tools, and Windows tools print backslashes, but only a repository-relative `src/auth/login.ts` anchored the search to that file: `/work/app/src/auth/login.ts` turned its directory names into uncovered words, made a strong search weak and named no governing requirement. The question is now rewritten before the search so `/work/app/src/auth/login.ts`, `C:\work\app\src\auth\login.ts` and `src\auth\login.ts` all behave like `src/auth/login.ts`. A path outside the workspace is left as written.

  Technical summary: `relativizeQuestionPaths` (`cli/src/intent-search.ts`) turns backslash paths into slash paths and strips the workspace root; `executeSearch` applies it to the question before anchors, topic and ranking are derived.

- 9d3e432: **A search card no longer repeats a short statement after its title.** A requirement whose statement is under 40 characters, such as "Login must reject an empty user name.", showed the text twice on its card line, because the closing period the title lacks made the two look different. The comparison now ignores trailing punctuation.

  Technical summary: the CLI and the runtime bundle agent-core, so they ship the change too. `cardHeadLine` in `agent-core/src/retrieval.ts` strips trailing whitespace and sentence punctuation from the statement before checking whether the title already contains it.

- 11c6c40: **`kb_search` keeps a requirement whose source is quarantined, and says what to do about it.** A requirement file with invalid front matter used to vanish from `kb_search` while the store still held it, so a firm rule could look absent right before an edit, and every search ended with "Run `kibi sync`", which cannot lift a quarantine. Search now reads such a file's readable fields and body, names each matched requirement that comes from a quarantined source in `notes` with the fix `kibi sync` printed for it, and the stale-store diagnostic says that syncing again cannot lift a quarantine instead of repeating the advice. An invalid-YAML source is no longer told to rewrite the entity with `kb_upsert`, which fails on the same front matter.

  Technical summary: `loadDecisionCorpus` reads an entity file whose front matter does not parse leniently (each top-level scalar line that parses on its own, plus the body; the cache version is bumped so earlier empty rows are re-read). `inspectQueryFreshness` returns the quarantined sources with their remediation, `staleStoreWarningNote` takes the reason codes, and `sourceExtractionRemediation` names the file edit for a YAML syntax error.

- 2c6c1ec: **`kb_search` leads with what governs, cuts what merely relates before it, and shows a reason whole up to 1,200 characters, a longer cut marked.** The answer layer is now the first key of the result (CLI JSON and MCP `structuredContent`), ahead of the ranked cards and `queryAnalysis`; inside it `governing` comes first and each requirement opens with its `id`, `title`, `statement` and `why`, with the evidence, look-alike rows and notes after. When an answer must shrink to its 16 KB budget, Kibi now removes look-alike (`ungoverned`) and superseded (`notGoverning`) rows first, then observations, ADR excerpts, and each governing requirement's tests, scenarios, exceptions and extra facts; a governing requirement's id, title, statement and reason go last and only when they alone exceed the budget (it used to drop whole governing requirements, the least relevant first, before any of that). `answer.truncated` is now true only when a governing requirement's statement or reason was shortened or a governing requirement was left out; evidence left out is counted in the new `answer.droppedEvidence` and does not set it. The result's own `truncated` flag is unchanged: it still says that more ranked rows exist. A governing requirement's reason of up to 1,200 characters (was 280) reaches the answer whole. A longer one keeps its opening sentences and its closing one, and `why.cut`, directly after `why.text`, says how many sentences were left out and the call that shows it whole, for example `reason cut: 2 more sentences; kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a reason that lives in the body); the same note replaces the text when the answer is trimmed to its byte budget. Earlier reasons and not-governing entries carry the same marker when cut, so nothing is cut silently. A result whose first next action is required (such as the firm-edit review's ask to record the person's reason) now lists `nextActions` before `data` in the JSON result; the review's text already opens with the ask, and a test now holds that.

  Technical summary: `trimEvidenceStep`, `trimGoverningStep`, `fitSearchAnswer`, `requirementStatementClipped`, `SearchAnswer.droppedEvidence`, `SEARCH_ANSWER_LIMITS.reasonChars`, `reasonCutNote` and `proseOf` in `packages/cli/src/search-answer.ts`; `leadWithAnswer` in `packages/cli/src/public/operations/discovery-executors.ts`; `EarlierReason.cut` and `reasonCutCall` in `packages/agent-core/src/reason-text.ts`; key order in `toKibiResult` (`packages/cli/src/public/operations/result-envelope.ts`). REQ-search-answer-reason-length is restated, and REQ-search-answer-cuts-governing-last and REQ-search-result-leads-with-governing are recorded; all three await the owner's approval.

- df55485: **`kb_search` shows a governing requirement's statement whole up to 1,200 characters, a longer one cut with a marker.** The statement of each governing requirement in the answer was clipped at 300 characters with only an ellipsis, which could hide the clause that mattered. It is now shown whole up to 1,200 characters. A longer one is cut to 1,200 characters and `statementCut`, directly after `statement`, names the call that shows it whole, for example `statement cut: kb_query {"id":"REQ-x"} shows it whole` (`{"id":"REQ-x","includeBody":true}` for a statement the body derives). A cut statement sets `answer.truncated`; when the answer must shrink to its 16 KB budget a statement is still removed after the reasons and the evidence, and its marker with it.

  Technical summary: `SEARCH_ANSWER_LIMITS.statementChars` (300 to 1,200), `requirementStatementCut` (replaces `requirementStatementClipped`), `SearchAnswerRequirement.statementCut` and `trimGoverningStep` in `packages/cli/src/search-answer.ts`. REQ-search-answer-statement-length is recorded and the 300-character clause leaves REQ-search-answer-governing-statement.

- 9d3e432: **A weak `kb_search` that names a symbol recorded in several files points at the action it offers.** The note said to read what is linked to that code with `kb_query sourceFile (see nextActions)`, but for a symbol that lives in several files no file is chosen and `nextActions` holds a `kb_search` with the files as `sourceLocations` instead. The note now says to search again with `sourceLocations` for the file the person will change; the note for a symbol in one file is unchanged.

  Technical summary: `executeDecisionSearch` in `cli/src/public/operations/discovery-executors.ts` picks the weak and abstained notes by whether the question named one file or an ambiguous symbol.

- a0d896c: **Agents ask less when a change stays inside what the person said.** The session brief and the `kibi-usage` and `kibi-decisions` skills now treat a request as a question only when it would make a recorded rule false or defeat its why. Work the rule's why allows that goes past what was said or tested, such as a list the person left open or an operation the rule's test does not cover, is a task: the agent does it and corrects the record's wording.

  `kb_record` and `kb_upsert` add a note to `nextActions` and `warnings` when a requirement's statement says "only", "solely", "exclusively", "nothing but", "nothing else" or "no other" and the person's words cited as `origin.ref` (a `human` origin) contain none of them, so the agent writes the statement in the person's scope. The write still succeeds, and an update that leaves the statement unchanged adds no note. The new `closing-words.ts` module holds the check.

- 1dc3c5a: **The skills describe what the hooks show now.** The `kibi-usage` hook-snippets guide gave "at most 3 rows" in the form `<title> — <symbol>`; it now lists the real limits (3 per event, 5 for a whole file, 10 per session) and every row form and marker the hooks print (`; why:`, `via`, `used by`, `[firm, in doubt: …]`, `[firm, contradicted]`), and says when a requirement is shown again. `kibi-decisions` no longer calls `kb_supersede` "a CLI route": it is an MCP tool and a CLI route.

  Technical summary: canonical skill text under `packages/runtime/src/skills`, mirrors regenerated with `sync-agent-skills.ts`.

- a082b26: **Skills point at the ready-made firm-edit reviews.** The `kibi-decisions` skill now says that the reviews to fill for a `firm_edit_unreviewed` finding are in `evidence.reviewInput` of the `kb_check` or `kibi check --staged --format json` result, so agents no longer pull them out of the suggestion text, and that the result of `kb_review_firm_edit` already includes the changed check on the reviewed files, so no separate check is needed right after it.

  Technical summary: `kibi-decisions` is 1.17.4; the mirrors are regenerated with `bun run sync:agent-skills`.

- b0b6f6c: **An unknown skill or skill resource is a typed rejection.** `kb_skills_load` and `kb_skills_read` with a skill id or resource that does not exist now fail with `SKILL_NOT_FOUND` or `SKILL_RESOURCE_NOT_FOUND` (or `VALIDATION_FAILED` for a path outside the skill), keep the message and the list of declared resources, and are recorded by anonymous telemetry as `rejected` instead of `error`. Other skill failures keep the original error as their cause.
- 0b9fbe7: **`kb_check` with `changed: true` and `kibi check --changed` take about 3 s instead of about 30 s when the working tree stages the whole knowledge base.** On an onboarded 180-requirement KB (about 830 `.kb` files not yet committed, three edited sources, a requirement written just before) the commit gate took 30 s before and 3.0 s now; the output is byte-identical apart from the snapshot tree hash, which covers the written requirement.

  The staged file-coverage analysis parsed every relationship shard and every staged requirement document again for each inventory entry, so its cost grew with the number of changed files times the size of the KB. It now indexes the `implements` rows of each shard once and collects the staged requirement documents once per analysis, and returns early for entries without symbols. The findings and their order are unchanged.

  Technical summary: `analyzeStagedFileCoverage` (`traceability/staged-file-coverage.ts`) builds a per-content `Map` of `implements` edges (memoized by content), the list of relationship paths and the staged requirement documents before the inventory loop; `edgesOf`, `changedRelationshipEvidence` and `relevantEntityEvidence` read from them.

- 1623673: **A staged file that loses its last requirement link is now flagged.** Editing a file such as a `.css` or `.json` while the same change removes its only `implements` link used to pass silently, because the link it had before the change still counted as ownership. Now a file that survives the change is judged by the links the change leaves, so `staged_file_ownership_missing` or `staged_file_impact_review_needed` appears. A deleted file still shows the ownership it had before.

  `analyzeStagedFileCoverage` takes ownership and relationship shards from the effective (post-change) state for every file whose status is not `D`, and from head only for deleted files. The owner-findings candidates in `check` come from the same coverage result, so removed links no longer leak into them.

- 5d13e61: **The commit gate and `kb_check` with `changed: true` run their SWI-Prolog checks side by side, so a check after a knowledge write takes about 2.3 s instead of 3.0 s.** On an onboarded 180-requirement KB (three edited sources, a requirement written just before, knowledge committed) the staged check took 3.0 s before and 2.3 s now (median of 3); the findings, messages and exit codes are byte-identical.

  The gate used to start the consistency check, the evidence-floor check and the symbol-rule check one after another, each in its own SWI-Prolog process that costs about a second to start. It now starts them together and reads each result where it used to run, so findings keep their order and an early exit (a blocking finding, a drifted inventory, an error) still stops at the same point. Whatever was started and not used is awaited and removed before the command returns, so no process or scratch store outlives it. A gate that is refused before it needs the symbol rules starts one scratch store it does not use, which costs a little CPU on that path.

  Technical summary: `createEarlyWork` (`traceability/early-work.ts`) starts a piece of work and returns a taker; `settle()` awaits everything started and discards the untaken results, and runs in a `finally` of the staged gate in `checkCommand`. `projectedTempKb` (`traceability/temp-kb.ts`) creates and projects a scratch store and removes it again if the projection fails.

- 6186207: **kibi check --staged and kibi check --changed no longer start five Git processes per changed file.** Judging a change of 1,600 new files took 51 s and now takes 4.5 s on Linux (400 files: 13.2 s before, 2.5 s after), with the same findings. The time grew with the number of changed files and with how slowly the platform starts a process, so a large working tree on Windows could keep the check busy for many minutes.

  The staged snapshot read each changed file's tree entry on both sides, its blob on both sides and its diff with a process of its own. It now reads the tree entries and the diffs for groups of paths (up to 12,000 characters of paths per call, under the Windows command-line limit) and the blobs in a few `cat-file --batch` calls sized from `cat-file --batch-check`, so no call returns more than 16 MiB. A file's diff is the section Git writes under its own header; a name Git quotes is diffed on its own. The per-file diffs use fixed `a/` and `b/` prefixes, so a user's `diff.noprefix` setting no longer changes the headers. The diff of a copied file now holds only its own section instead of also holding its source's edit, so its hunk ranges are the copy's own. A path that was a file and is now a directory is read as the deleted file alone: before, the first file under the new directory was read in its place, so the staged result described the deleted path as an unsupported file.

- e4e1520: **`kb_supersede` honours `dropsReason`.** A reason for dropping an assumption or relationship of the replaced requirement is now applied and noted in the plan, as it already was in `kb_upsert`.
- e4e1520: **A symbol re-pointed by `kb_supersede` keeps its source coordinates.** The command syncs the symbols it moved right after the write, so their source file and line are not left empty until the next sync.
- 3859a4d: **Replace a requirement from the MCP server.** `kb_supersede` is now an MCP tool, so an agent on any host can plan and apply a supersede without a shell. The default tool list grows from 19 to 20 tools.

  Technical summary: `kb_supersede` joins `MCP_TOOL_ORDER` and the tool registry and runs the same operation as `kibi supersede`; the `core` profile is unchanged and the tool is offered through the CLI route at level `remember`. The operation description and two field descriptions are shorter, the full-list size ceilings in the tool-surface test rise from 126,000 to 133,000 characters and from 62,000 to 67,000 model-facing characters, and the docs, skills, contract fixtures and tool-count proof now say 20.

- e4e1520: **A firm requirement can no longer be replaced without the person's words.** `kb_supersede` now checks the requirement being replaced, not only the new one: replacing a firm rule, or writing a firm replacement, is refused with `firm_without_human_words` unless `origin.ref` quotes the person.
- 519da4b: **`kibi supersede` replaces a requirement in two calls and moves everything that pointed at it.** The first call takes the old requirement, a new id, the statement, the reason and where it comes from, writes nothing and returns a hash-bound plan: the new requirement with its `supersedes` link and the old firmness, reason and assumptions carried over, the old one closed, every implementing symbol, scenario and test re-pointed with the old edges removed from the store, the relationship shards and the symbol manifest, facts cloned for clauses whose text is unchanged, the tests to prove again, and every source line that tags the old requirement. The second call sends the plan's `approvedPlanHash` and writes everything or nothing. Source files are never edited, and proof receipts are never changed. A link the plan neither moves nor finds in `keep` blocks it, a firm rule needs the person's words, and a stale hash writes nothing.

  Technical summary: `operations/supersede/inventory.ts` reads every reference to the requirement from the shards, the symbol manifest, authored front matter, test proof fields and tracked source lines, without the store. `plan.ts` turns that into a `kibi.compile-plan.v1` body with `retractions`, byte-exact source writes and a `supersede` report; `execute.ts` applies it through `executeApplyPlan`, whose store commit now retracts the plan's relationships in the same transaction (`kb_commit_upsert_batch/3`) and whose file writes can render steps over a prepared source write. `kb_supersede` joins the operation catalog (28 operations) as a CLI route. The `kibi-decisions` skill recipe for superseding a rule now uses the two calls.

- 876f0ac: **Requirement links follow a renamed function.** When a commit renames a linked function, class, method or constant and leaves its definition otherwise unchanged, `kibi sync` moves the symbol record to the new name and prints one line for each record it moved, so the requirements keep pointing at the code that carries them.

  The record keeps its id, links and history; only its `title` (and its `sourceFile`, when Git moved the file) changes in `.kb/symbols.yaml`, which is then ready to commit. A rename is moved only when it is one-to-one: the old definition, read from the file's recent history with the old name written as the new one, must equal exactly one unrecorded declaration of the file now, which also covers helpers renamed in the same commit, linked or not: every declaration the old version had and the new one lacks is compared, and each rename found is written into the old texts of the rest until a round finds nothing new, so a function whose body changed only because it calls renamed helpers keeps its links. The names are also paired across every source file the change touches (committed range and working tree), nested and unexported functions, constants, classes, methods and function-valued properties included, so a caller of `repo.countX(` in one file follows a helper renamed inside a factory in another. A definition that changed as well, or two new names that fit one old definition, leave the record as it was.

  Technical summary: `detectDeclarationRenames` in `traceability/symbol-rename.ts` compares normalized declaration text; `moveRenamedSymbolLinks` in `commands/sync/symbol-renames.ts` reads earlier versions with `git show`, resolves moved files with `git diff -M` and `git log -M`, and rewrites the manifest block in place. Plain `kibi sync` runs it before the manifest is hashed; a compile-only or validate-only sync does not.

- 79a94f8: **Telemetry events say whether they come from internal use.** Anonymous telemetry events carry an `internal` flag, so maintainer and benchmark runs can be filtered out of usage figures. Whether events are recorded, the channel and every other field are unchanged.
- 11c6c40: **A hand-written requirement file Git does not track is named, not silently ignored.** `kibi sync` compiles tracked sources only, so an untracked `.kb/` file printed "no changes", `kibi status` said fresh, and `kb_search` asked for a sync that changed nothing. Sync now prints a note naming each such file with `git add <file>`, `kibi status` and `kb_status` report it as the stale reason `untracked_authored_source`, and `kb_search` gives the same fix instead of "Run `kibi sync`". A file `kb_upsert` wrote has a pending-source receipt and is not affected.

  Technical summary: `untrackedAuthoredSourceReasons` lists untracked `.md` files under the entity lanes that no pending-source receipt covers; it feeds the sync note, the status stale reasons and the search freshness reasons, where it replaces the `unindexed_corpus_entity` reason of the same file.

- cba465a: **`kb_upsert` writes a batch all or nothing, and can remove relationships in the same call.** `plannedFacts` is no longer a preview only: without `dryRun`, the facts and the requirement that rests on them are checked once together for contradictions and written together, and any refusal leaves no file, no store entry and no pending-source receipt behind. The new `removeRelationships` input (`[{type, from, to}]`) removes relationships in the same atomic write, from the store, the relationship shards and the authored documents, so a removed link does not come back at the next sync.

  Technical summary: `batch-upsert.ts` stages the planned facts in order and plans the removals; `executeUpsert` publishes each fact's document, the payload, the shards and the removals as saga steps and commits through `kb_commit_upsert_batch/3`, which retracts the edges in the same RDF transaction as the entities. `checks:what_if_analysis` takes `unrelate/1` entries, so the one joint preview stages the removal. The relationship delete now shares its preflight and file publication (`preflightRelationshipRemovals`, `publishRelationshipRemovalFiles`) with this path. A batch whose payload is not a requirement is now refused for a contradiction it introduces, as its commit would refuse it. A symbol payload cannot be batched.

- 94fdaa6: **`kb_upsert` fills in what it can compute.** A requirement write no longer fails on the semantic inventory version, source field, source hash or logic claims: Kibi derives them from the statement, and a value you send that is stale or malformed is replaced instead of refused. An update that only adds a link no longer needs `properties.title` and `properties.status`; the stored ones are kept. The result lists each value Kibi filled in or replaced in `derivedFields`. A claim's `status` in `semantic_inventory`, `why`, `origin` and `firmness` are still yours, and the coherence checks (missing propositions, a firm decision, unresolved symbols, pair reviews) still refuse as before.

  Technical summary: `validateUpsertForCommit` strips `semantic_inventory_version`, `semantic_source_field`, `semantic_source_hash` and `logic_claims` from a requirement payload before judging it, so the existing inventory derivation (`withServerSemanticInventory`) always applies, and `inheritStoredIdentity` reads the stored entity only when title or status is missing. `derived-fields.ts` builds the `{field, action: filled|replaced|ignored}` report returned as `derivedFields` by `kb_upsert` and `kb_validate_upsert`. The input schema no longer requires `properties.title` and `properties.status` (a create without them is still refused by entity validation) and no longer constrains the version constant, hash pattern, source-field enum or claim-key pattern of the derived fields. Contract goldens and MCP fixtures are regenerated.

- e4e1520: **`kb_upsert` and `kb_validate_upsert` accept a link-only write.** `properties` is no longer required, so a write that only adds relationships needs just `type` and `id`.
- 5b46a2e: **`kb_upsert` reads a relationship written as `{type, target}`.** A symbol upserted with `relationships: [{type: "implements", target: "REQ-x"}]`, the shape `.kb/symbols.yaml` uses, is now recorded as `{from: <the symbol>, to: "REQ-x", type: "implements"}` instead of failing validation, and the result lists the rewrite in `aliasesApplied`. When the upserted entity cannot start that type (a symbol with `verified_by`), the call is refused with a `retry` carrying `{from, to, type}`: the target as `from` and the entity as `to` when the type can only end at that entity's type, otherwise a `<placeholder>` naming the source. `dryRun` lists the same input as its next action. `{from, to, type}` is accepted as before.

  Technical summary: `normalizeUpsertInput` (`cli/src/operations/mutation/upsert-input.ts`) runs as the operation's input `normalize` (before schema validation) and again in `executeUpsertRequest`, deciding by the same entity-type table as the manifest extractor (`VALID_RELATIONSHIP_DIRECTIONS`, now exported and checked against `schema/relationships.pl`). A row it cannot start is refused with the `relationship_source_unreachable` issue; the retry comes from `retryForIssues` (the write and `withDryRunRetry`) and from the new `InputRecovery.refineRetry` hook on a schema refusal. kb_upsert's result schema gains `aliasesApplied`.

- e4e1520: **A `Why this changed` section is kept as written, and the staged gate checks the supersede reason.** `kb_upsert` and `kb_supersede` no longer fold that section into `Why`, and `kibi check --staged` now reports a staged requirement that replaces another without a reason, which the consistency gates used to let through.
- Updated dependencies [30563b6]
- Updated dependencies [b723cd9]
- Updated dependencies [1eed363]
- Updated dependencies [519da4b]
- Updated dependencies [cba465a]
  - @getkibi/core@0.37.0
  - @getkibi/plugin-builtin@1.0.1

## 2.35.1

### Patch Changes

- 01d37e5: The install commands Kibi prints now use the package manager your project already uses. `kibi doctor`, `kibi init`, the bootstrap plugin offers, the SWI-Prolog bundle messages, plugin install problems and the tree-sitter grammar pack hints name `pnpm add -D`, `yarn add -D` or `bun add -d` for a project with that lockfile, or its `packageManager` field, instead of npm, so following them no longer leaves a second lockfile. A workspace member uses the lockfile at its workspace root, and a project with none still gets npm.
- 01d37e5: Projects that still depend on the earlier unscoped `kibi-cli`, `kibi-mcp`, `kibi-core` and `kibi-runtime` names now get their update through `npm update`: each name publishes a deprecated forwarding release inside the version range of its last unscoped release, so existing ranges resolve it, and it depends on the matching `@getkibi` package. The forwarding releases also ship type declarations and the packages' JSON data, so TypeScript imports and data imports through the old names keep working. The publish workflow now waits until npm serves each version before the later steps run, and those steps can be retried from Run workflow once everything is on npm.

  The four packages declare `publishConfig.access: public`, which the forwarding releases and the scoped packages need to publish.

- 01d37e5: `kibi record` and `kb_upsert` with `implementedBy` now link Go, Python, Rust and other non-TypeScript symbols. They ask the project's active symbol-extractor plugin, such as `@getkibi/plugin-treesitter`, and name each declaration as `kibi sync` does, instead of refusing it as unknown. When no plugin reads the language, the refusal says which plugin to activate in `package.json`.
- 01d37e5: A firm requirement whose code changed since the person last confirmed it now shows that doubt wherever an agent reads it: `kb_query` by id, the governing requirements of a `kb_search` answer, the question a host hook asks before an edit and the permission prompt, not only the commit check. The check for changed code also counts a changed number that the requirement names and splits identifiers on case and underscores, so raising `MAX_RETRIES` from 3 to 5 puts "at most 3 times" in doubt. A `kb_search` page that is empty because of `limit: 0` or an offset past the last result now says so instead of reporting that the search found no match.
- 01d37e5: Kibi's Git hooks and the install step that sets them up now work in repositories where the CLI is installed in a workspace member or under Yarn Plug'n'Play, instead of stopping every commit or silently installing no hooks. The hooks look in the repository root, in every tracked package that depends on Kibi and in the Yarn Plug'n'Play runtime, and `kibi doctor` fails the pre-commit check when the hook cannot find the CLI. The step that installs the hooks finds `@getkibi/cli` or `kibi-cli` from any tracked `package.json`, and under Yarn 2 or newer, which never runs `prepare`, `kibi init` puts it in `postinstall`.

  The core, CLI and runtime packages set `preferUnplugged`, so Yarn Plug'n'Play unpacks their binaries and native files.

- 01d37e5: Upgrading a project from the unscoped `kibi-cli` packages to `@getkibi/cli` now tells you what to run. The update notice and `kibi doctor` name the command for the way Kibi was installed and, when the old `kibi-cli` is still in the project, remove it first so the old version does not keep the `kibi` command. The notice keeps its own cache file, so it no longer reads the older release's answer, `kibi --version` and the fresh-clone messages name `@getkibi/cli`, and a configured plugin or grammar pack whose installed copy predates the move to the scoped name is reported with the command that replaces it instead of failing as missing.
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
- Updated dependencies [01d37e5]
  - @getkibi/core@0.36.1
  - @getkibi/plugin-sdk@0.10.1

## 2.35.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, the host packages, plugins and grammar packs). The commands (`kibi`, `kibi-mcp`), the MCP Registry server id (`io.github.Looted/kibi-mcp`) and the KB format are unchanged. Move a project by replacing the old packages with the new ones; the install guide's "Moving to @getkibi packages" section has the steps.
  - This release publishes the old unscoped names one last time as forwarding packages that install and run the matching `@getkibi` version (`kibi-cli`, `kibi-mcp`, the host packages and the plugins), so `npm update` moves an old install onto the new code. Running `kibi` or `kibi-mcp` through one prints a one-line notice on stderr; `KIBI_SILENCE_MIGRATION_NOTICE=1` hides it. `kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages have no code to forward and get no new version. Every old name is marked deprecated on npm with a link to the guide.
  - The Claude Code, Codex, Cursor, ZCode, Vibe and Antigravity launchers and the MCP workspace router find `@getkibi/mcp` and still accept a project that installs only `kibi-mcp`.
  - `kibi-plugin-*` and `kibi-lang-*` names in `package.json` `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` are read as the matching `@getkibi` package, and a plugin installed only under its old name loads from the `@getkibi` package it forwards to.
  - The OpenCode plugin reads `@getkibi/opencode` and `kibi-opencode` entries in `opencode.json`, updates the package the entry names, and tells a `kibi-opencode` entry to switch.
  - The Codex and Cursor packages declare `@getkibi/cli` and `@getkibi/mcp` as peer dependencies.

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- 3754059: npm package pages now say what each package does and who it is for. `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, the Codex, Cursor and OpenCode plugins, `kibi-plugin-sdk` and `kibi-plugin-builtin` have descriptions that name Kibi as the requirements framework for AI coding agents and gain npm `keywords` (requirements, requirements traceability, AI coding agents, MCP and the agent hosts they serve); the VS Code extension gains the same search keywords. The MCP registry entry for `kibi-mcp` now opens with the same definition.
- 8f66efc: Kibi's plugin packages now declare `kibi-plugin-sdk` consistently as a peer dependency rather than a nested runtime dependency, preventing an older `kibi-cli` install from silently pulling a newer plugin version compiled against a newer `0.x` plugin SDK. `kibi-runtime` now declares `kibi-plugin-sdk` directly so consumers installing `kibi-mcp` or `kibi-runtime` always satisfy the peer requirement cleanly.

  Technical summary:
  - Moved `kibi-plugin-sdk` from `dependencies` to `peerDependencies` (and `devDependencies`) in `kibi-plugin-builtin`, `kibi-plugin-jev`, and `kibi-plugin-ui`, matching `kibi-plugin-search-hints` and `kibi-plugin-treesitter`.
  - Added `kibi-plugin-sdk` to `kibi-runtime` `dependencies` to satisfy `kibi-plugin-builtin` and `kibi-plugin-search-hints` peer requirements.
  - Hardened the npm publish workflow (`publish.yml`, `scripts/release-state.ts`, `scripts/run-release-state.ts`) to stage all tarballs under `--tag staging` with brand-new packages uploaded first, and promote `latest` in dependency order only after all uploads succeed (plus `workflow_dispatch` for clean partial reruns on `master`).

- Updated dependencies [9b05bd9]
- Updated dependencies [1abb284]
- Updated dependencies [3754059]
- Updated dependencies
- Updated dependencies [8f66efc]
  - @getkibi/core@0.36.0
  - @getkibi/plugin-builtin@1.0.0
  - @getkibi/plugin-sdk@0.10.0
  - @getkibi/plugin-search-hints@3.0.0
  - @getkibi/swipl@1.2.0

## 2.34.1

### Patch Changes

- Windows x64 bundled SWI-Prolog now publishes under `@getkibi/swipl-win32-x64` so npm's unscoped name filter no longer blocks the release. Existing installs pick up the scoped optional dependency automatically when updating `kibi-swipl`.
  - Renamed `kibi-swipl-win32-x64` to `@getkibi/swipl-win32-x64` in the `kibi-swipl` resolver, `optionalDependencies`, package catalog, and release manifest.
  - Updated `kibi-runtime` build externals and `kibi-cursor`'s worktree resolver to recognize `@getkibi/swipl-*`.

- Updated dependencies
- Updated dependencies
  - kibi-core@0.35.1
  - kibi-swipl@1.1.1

## 2.34.0

### Minor Changes

- 71f0537: Agents now get Kibi's change steps where they actually look, and stop asking you about things that are not decisions. The session brief every Kibi surface opens with says when to take each step: record a rule you state in the same turn, without asking, and run the linked tests and `kb_check` with `changed: true` before the final message. `kibi init` now builds the `AGENTS.md` section from those same lines, so agents without a Kibi plugin read the same steps. A rule you state is approved by your own words: `kb_record` no longer asks you to confirm its statement, and the stop reminder skips the signoff view when that is all a session recorded. Run `kibi init` again to refresh the `AGENTS.md` section; `kibi doctor` reports it as outdated until then.

  Technical summary:
  - `kibi-agent-core`: `SESSION_BRIEF_LINES` reworded (record in the same turn, no permission needed; tests and `kb_check` with `changed: true` before the final message); the no-Git variant replaces that step. The firm-edit notices and the signoff stop reminder say a keeps receipt needs no approval from the person and that a rule recorded in their own words needs no signoff view.
  - `kibi-cli`: `agentInstructionsFor` builds the managed `AGENTS.md` section from `sessionBriefFor`, adds whom to ask, firm-code edits, committing and the skill line; `captureFollowUp` no longer lists a statement `signoff` in `approvalsNeeded` (`CaptureApproval.kind` drops `signoff`); `kb_review_firm_edit`'s description says a receipt needs no approval.
  - Skills: `kibi-usage` 3.2.0 (load-trigger description, the ask-only-for-decisions rule, call shapes, `nextActions` sent as returned, tests and changed check before the final message, levels, commit only when committing, new `resources/proof-first.md`); `kibi-decisions` 1.16.0 ("What needs the person, and what does not", level-aware recording, shorter validation list, inline `kb_review_firm_edit` shape); `recording.md` "After kb_record"; `workflows.md` recipes record through `kb_record` and the closeout contract becomes "Finishing a change"; `hook-snippets.md` documents the changed check line and `symbol_semantic_review_needed`.
  - KB: `REQ-kb-upsert-approvals-needed` no longer lists the statement signoff; new `REQ-init-agent-instructions-carry-brief` and `REQ-kibi-skills-ask-only-for-decisions` with scenarios and tests.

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

- 17bb194: Every operation result now keeps its data within 24,000 characters, on MCP and on the CLI JSON route alike. On a large KB, `kb_coverage` returned 5 MB by default and 21 MB with `limit: 500`, which hosts with a tool-result cap refuse.
  - One shared fitter cuts list results (`kb_query`, `kb_search`, `kb_find_gaps`, `kb_graph`, `kb_sparql_remote`) to the rows that fit, always at least one. A cut result carries `truncated`, `truncation` (`returned`, `total`, `omitted`, `nextOffset`), a `RESULT_TRUNCATED` info diagnostic and a next action that repeats the call with the next `offset`. A single row past the budget is cut and names the parts it left out in `omittedFields`.
  - `kb_coverage`, and `kb_query` without an `id`, return summary rows unless the call passes `fields: "full"`. `kb_coverage` returns `repairPlanSummary`, `symbolRepairPlanSummary` and `migrationPlanSummary` unless `fields: "full"`, reports `matched` (the rows its filters select), and fits its own result to the budget.
  - A repeated `kb_coverage` call on an unchanged store reuses the computed report instead of recomputing it for every page.
  - A `kb_check` with `rules` lists its findings in pages (new `offset` input) instead of in full. The `symbolDebt` file list fits into what the budget leaves and counts the rest in `filesOmitted`.
  - `kb_graph` takes `offset` and reports `nodeCount`; `maxNodes` and `maxEdges` are capped at 2,000 and 5,000.
  - A list or report read whose data is still over 64,000 characters is refused with `RESULT_TOO_LARGE`. Outputs with no smaller form, such as `kb_status`, are returned whole.
  - `kb_job_status` returns a finished job's data once instead of with its text.
  - The `kibi coverage`, `report`, `signoff`, `migrate` and `query` commands still print the whole report.

- a4019b7: Search hints are now on by default. `kibi-plugin-search-hints` ships with `kibi-cli` and `kibi-runtime` (and so with the MCP server and every agent integration). On every default `kb_search`, its meaning scores are fused into the decision-card ranking and up to seven additional related decisions appear in `queryAnalysis.hints.items`, with no setup. A project that names its own `kibi.search-hints.v1` provider in `kibi.plugins` keeps it, in any mode, and `kb_search` with `hints: false` still skips hints for one call.

  The bundled model package adds about 33 MB to an install. Its model is English-only. To turn the default off, for example because the knowledge base is not written in English, the environment does not allow a bundled model, or another provider is configured instead, list the package in `package.json`:

  ```json
  { "kibi": { "declinedPlugins": ["kibi-plugin-search-hints"] } }
  ```

  The provider stamp of the bundled plugin reads `external: false`, which tells it from a provider the project configured. Bootstrap no longer offers the plugin, and the bootstrap and usage skills say it is on and how to turn it off.

- 5892438: Reads on a compiled branch store now auto-compile tracked `.kb/` drift when auto-sync is enabled and always report confirmed staleness (`meta.syncState: "stale"`, `branch_store_stale` diagnostic, `answer.scope.syncState`, and a stale-store warning note preserved even when large `kb_query` results are budget-truncated) instead of silently answering as if nothing governs. Dead engine daemon sockets (`ECONNREFUSED`) are reclaimed immediately under the start lock and publication lease while failing closed on non-socket files and ambiguous socket errors and waiting safely for draining daemons. `kb_search` lifts 2-hop tests, 2-hop scenario-assumed clause facts, and up to 3-hop supersession chains in search hints, includes non-superseded `closed` requirements in hint candidates, reranks current ADRs upward on unfiltered broad rationale queries without altering scores or thresholds, and points weak rationale answers to `kb_query({"type":"adr"})`.

  Technical summary:
  - `#829.2`: `ensureBranchStoreCompiled` in `packages/cli/src/utils/auto-compile.ts` detects tracked `.kb/` markdown, relationship shard, symbols manifest, and compiler-fingerprint drift via a persisted `(mtimeMs, ctimeMs, size, ino)` memo (`freshness-memo.json` with Git's racy-tick guard) in the gitignored branch store and runs `executeSync({ compileOnly: true, lockTimeoutMs: 500 })` with single-flight, pending-receipt filtering, extraction-failure hash guards, and 60 s failure backoff; `packages/vibe/bin/hooks/kibi-common.mjs` defaults `KIBI_AUTO_SYNC=0` in hooks; `status.pl` checks `.kb/relationships` shards (`relationship_source_newer`) and exposes query-scoped `kb_query_freshness_json/2`; `discovery-executors.ts`, `result-envelope.ts`, `result-budget.ts`, and `contracts.ts` propagate confirmed staleness across `kb_query` and `kb_search`.
  - `#829.3`: `EngineClient` and `runEngineDaemon` in `packages/cli/src/engine.ts` probe sockets via `probeEngineSocket` (verifying `lstatSync(socketPath).isSocket()` on POSIX paths and unlinking at 0 ms on `ECONNREFUSED` under `startLockPath`), touch `.sock.pid` every 250 ms via recursive `setTimeout` during `shutdown()` drain, anchor start-lock staleness to `statSync(lockPath).mtimeMs` with a 1 s boot keepalive, and wait up to 5 s for draining daemons on `sync --rebuild` and `branch migrate`.
  - `#829.7`: Extracted shared multi-hop requirement lifting into `packages/cli/src/requirement-lifting.ts` for `search-answer.ts` and `search-hints.ts` (2-hop `TEST -> SCEN -> REQ`, 2-hop `FACT <- assumes <- SCEN <- specified_by <- REQ`, up to 3-hop `supersedes` resolution, no `relates_to` or `adr` lifting), made non-superseded `closed` requirements eligible in `searchHintsEntities`, added a pure broad-rationale ADR sort-key rerank (`isBroadRationaleQuery`) in `intent-search.ts`, and added a weak-answer `kb_query({"type":"adr"})` note on unfiltered rationale searches.

### Patch Changes

- 6b4bb5d: The `kibi-usage` proof guide says that a `calls` claim excludes only the members it names: "never call `exec.Command`" still proves for code that uses `exec.CommandContext`, `&exec.Cmd{...}` or `exec.LookPath`. For a rule like "never run a process", list every member that does it, or use a prefix such as `os/exec.*`.
- 6cdc2ee: `kb_search` now accepts `question` as another name for `query`, over MCP and on the CLI JSON route. Agents that call `kb_search` before its schema is in their prompt often send `question`; that call used to fail with `VALIDATION_FAILED`, and some hosts then printed the whole input schema back (about 5,000 characters). Input that sends both `query` and `question` is still refused, and the advertised schema still lists only `query`.

  Technical summary: an input field can declare other accepted names with the `x-kibi-input-aliases` schema marker (`packages/cli/src/public/operations/input-aliases.ts`). `prepareOperationInput` and the MCP tool wrapper rename a declared alias to its field before validation when the field itself is absent; `advertisedInputSchema` drops the marker.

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

- 15c0170: `kb_search` and `kb_check` give each entity, statement and piece of advice once.

  `kb_search`: a result whose entity the answer already quotes (a governing requirement with its whole statement, a fact with its claim) now carries only its `entity` `id`, `type` and `title`, its `score` and its `reasons`, without the snippet and evidence that repeated the answer. Every other result keeps its summary fields, and `fields: "full"` returns every result whole. On the repository's own questions a search result is 8 to 15 percent smaller.

  `kb_check` with impact diagnostics:
  - A `requirement_statement_unverified` diagnostic quotes the requirement's statement once, in `evidence.statement`; its message points there instead of quoting it again.
  - Advice that diagnostics of one kind share is listed once in the new `impactAdvice` array. Each such diagnostic carries `advice`, its index there, in place of `suggestion`; a diagnostic with advice of its own keeps its `suggestion`. The text output and `kibi check --staged` are unchanged.
  - `extractedSymbols` entries no longer list `linkedEntityIds`; `linkedEntities` lists every link with the symbol it comes from.

  A check scoped to a large file is 18 to 23 percent smaller, and a scoped check that was refused as over the 64,000-character ceiling (for example on `packages/cli/src/search-answer.ts`) now returns.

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

- 79f5a84: An abstained or weak `kb_search` answer now says what to do next in its structured result, not only in the text. When the first page of a search abstains or matches weakly, `nextActions` holds a `kb_query` that lists the requirement titles (of the `type` filter when one is given), with the reason that a weak or abstained search is not evidence that nothing is recorded and that the titles show the words to search with. Weak and abstained searches also carry a `notes` field with the corresponding guidance. A file path written in the question adds a `kb_search` next action that repeats the question with that path as `sourceLocations`, and a question about contradictions adds a `kb_check` next action with the `domain-contradictions` rule; both mirror advice the text already gave.
- 4cddea5: `kb_search` and `kibi search` now answer a question with decisions: five one-line cards for the requirements and ADRs that match it best, and up to seven more decisions related by meaning.
  - Each card is one line of at most 300 characters. The words of the question are ranked over each decision's title, statement, facts and implementing symbols, and decisions scoped to the files you pass rank first. Near-identical decisions share one card, which lists the ones folded into it (`fields: "full"`).
  - When the search-hints plugin is installed, its meaning ranking is fused into every search instead of being asked only for weak answers, and the decisions it finds that are not already a card are listed beside the cards. A decision is credited with the meaning of the scenarios, tests and facts it links. Without the plugin, or when it fails, the words rank alone.
  - A requirement is named as governing only when its card covers at least half of the question. When no card does, the answer is weak: it names no governing requirement, lists the question's words that no decision holds, and never says that nothing governs.
  - Passing `type` (`fact`, `scenario`, `test`, `symbol`) searches those entities as before, ten rows by default.
  - `kibi.search-hints.v1` providers are now asked to score every decision and the entities it links, up to 50,000 entities per call (`SEARCH_HINTS_MAX_LIMIT`), instead of returning at most 20 hints.

- Updated dependencies [708d968]
- Updated dependencies [15b57e2]
- Updated dependencies [c1fe951]
- Updated dependencies [df6dbfd]
- Updated dependencies [17bb194]
- Updated dependencies [4cddea5]
- Updated dependencies [a4019b7]
- Updated dependencies [ac9b526]
- Updated dependencies [5892438]
- Updated dependencies [b011b59]
  - kibi-core@0.35.0
  - kibi-plugin-search-hints@2.0.0
  - kibi-swipl@1.1.0
  - kibi-plugin-builtin@0.7.1

## 2.33.0

### Minor Changes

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

- 4e808b8: An edit of code that implements a current firm requirement now needs the agent's recorded verdict before it can be committed, on every host and without one. `kibi check --staged` blocks a staged change inside such a symbol (`firm_edit_unreviewed`) until each edited symbol has a current `keeps` receipt, written by the new `kibi review-firm-edit` command to `.kb/firm-edit-reviews/<REQ-id>/<file>--<symbol>.json`. A receipt is bound to the requirement's statement and the symbol's code when it is recorded, so it stops matching when either changes. A `changes` verdict keeps the change blocked (`firm_edit_breaks_rule`) until the requirement is superseded with the person's words. The finding prints the exact input to pipe to the command, and `kb_check`'s impact diagnostics report the same findings during the work.

  Receipts are the agent's judgment, never the person's approval: `kibi signoff` lists each one under its requirement as judged by the agent, not approved by you. The Claude Code PreToolUse hook no longer asks about an edit whose symbols all have a current `keeps` receipt, and when nobody can answer its question it tells the agent how to record one and retry. The Codex, Cursor and ZCode pre-edit notices name the command. `KIBI_CONFIRM_FIRM_EDITS=0` still turns off only the hook question, never the staged gate. The command is CLI-only, so the MCP tool list does not grow.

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

- 95c1d4b: Loading the `kibi-usage` skill now costs about 4.8k characters instead of 55k. Its body is the arc an agent follows on every change: choose the interface, search for prior intent, edit, record the decision, check and commit. Second-agent edits, the predicate decision tree, requirement size, domain subjects, reading a hook snippet, quantified claims, entity bodies and firmness, and typed results moved to resources the body names, so an agent reads them with `kb_skills` (`action: "read"`) only when a task needs them. The skills no longer teach a dry run before and a read-back after every write: one `kb_upsert` reports what it wrote, and `dryRun: true` stays as an optional preview. `kibi-commit-review` now says not to edit `.kb` files by hand and that staging `.kb` with the change is expected, instead of forbidding any opening of a file under `.kb`.

  Technical summary: kibi-usage 3.0.0 keeps a 3.4k-character body and adds `resources/interfaces.md`, `hook-snippets.md`, `recording.md`, `results-and-recovery.md`, `second-agent-edits.md`, `domain-subjects.md`, `quantified-claims.md`, `predicate-ontology.md` and `requirement-size.md`; two paragraphs written for single evaluation cases were removed. kibi-commit-review 1.7.0, kibi-decisions 1.14.0, kibi-freshness 2.4.0 and kibi-traceability 2.6.0 drop the default dry-run and read-back steps. Host mirrors, canonical hashes and the CLI's bundled copy are regenerated. The SkillOpt `safe_typed_mutation` signal "symbol readback after write" becomes "symbol queried before write", and the optimizer prompts no longer ask candidates to add a read-back.

- 5c0f71b: Agents are no longer told that a request sets a rule just because it describes today's behavior. A prompt such as "API keys currently never expire; add a 90-day expiry" used to trigger the "this request reads as a rule" note on "never". Now "never" and "always" count only as an instruction ("Never log keys", "make sure we always ..."), questions and code are ignored, and "must", "from now on" and the other deontic phrases count as before. The session-start text, the `kibi init` agent instructions and the kibi-usage and kibi-decisions skills now also say what a conflict is: a request that would make a recorded requirement false, including narrowing it or adding an exception. Touching the same code is not a conflict, and an agent that cannot tell asks.

  `statedRule` (kibi-agent-core) splits the prompt into sentences with fenced and inline code removed, skips questions other than requests ("Can you make sure ...?"), and matches `never`/`always` only at the start of a clause or after "make sure"/"ensure". The Claude session-start context is reworded to stay within its 1,200-character budget. kibi-usage 2.49.0, kibi-decisions 1.11.0. Run `kibi init` to refresh the managed Kibi section of `AGENTS.md`.

- f9e92c5: Each governing requirement in the `kb_search` answer now carries `why`, its recorded reason, so a question about why a rule is what it is can be answered from the record in one call.
  - `why` is `{ recorded: true, text, from }` or `{ recorded: false }`. The reason comes from the requirement's `rationale` field, then its "Why this changed" section, then a Why, Rationale or Context section, then a linked current ADR's decision; a section that says "Reason not stated" records none. `text` is at most 280 characters.
  - When the answer must shrink to its byte budget, the reason text goes after ADR excerpts and side lists, before the requirement's own facts and links.
  - The answer note and the `kibi-usage` skill say to quote the recorded reason, not a neighbouring requirement's, and to say none is recorded when `why.recorded` is false.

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

- e4ed60a: A refused CLI JSON call no longer tells the agent to retry it. Every KB rejection (validation failures, contradictions, firm-decision locks, missing relationship endpoints) and every refusal with its own code now reports `retryable: false`, so agents fix the input instead of resending the same call.
  - The CLI JSON route reports a thrown `KbRejection`, directly or as the cause of a wrapping error, as `OPERATION_FAILED` with `retryable: false`. An unexplained failure stays `retryable: true`.
  - `OperationError` is not retryable unless the code that throws it says so. `SOURCE_PATH_INVALID`, `SOURCE_FORMAT_INVALID`, `SOURCE_FORMAT_UNSUPPORTED`, `SOURCE_ENTITY_MISMATCH`, `DOCUMENT_PATH_REQUIRED`, `PROTOCOL_VALIDATION_FAILED` and `PROLOG_UNAVAILABLE` now report `retryable: false`. `SOURCE_MUTATION_LOCK_TIMEOUT` and `WORKSPACE_SNAPSHOT_UNAVAILABLE` stay retryable.
  - An `OperationError` from a bundled copy without a `retryable` field reads as not retryable on MCP too.

- b23a13a: Docs and skill text now match the smaller default tool list and the shared session brief. They no longer say that every session lists all 16 MCP tools, and each host plugin's README describes what its session start now adds.
  - The `operation-access` resource of `kibi-usage`, the CLI reference, Connect an agent, the OpenCode Code Mode note and the `kibi-mcp` README say that a session lists six tools unless the `full` profile is chosen, and that the rest run through the CLI with the same input.
  - The Claude Code, Codex, Cursor and ZCode READMEs describe the shared session brief their session start adds.
  - `kibi-commit-review`'s staged-gate resource points at the `kibi-usage` Record step. It used to point at the Safe workflow section, which the core-arc split removed.
  - The landing page FAQ says `kb_check` reports how many rules it evaluated, now that the rule list appears only when a default rule did not run.

- 2c2b2f6: Two installs of one Kibi release can now share an engine. The engine daemon serves every client with the same package versions, core-source digest and SWI-Prolog, so a project-local install and a second install of the same release (a global one, or a source checkout built at the release commit) talk to one daemon. Each client used to ask the daemon to load core modules such as `checks.pl` or `discovery.pl` from its own install's directory; the daemon had already loaded them from its own, SWI-Prolog refused to load a second copy, and every `kibi check` and `kb_check` in that workspace failed with "Access denied or KB locked".
  - Clients now ask the engine to load the module of the same name next to the `kb.pl` it runs, and fall back to their own copy only in a process with no `kb` module. An explicit `KIBI_<MODULE>_PATH` override in `kibi-mcp` still loads the named file; an empty one is unset, as before. `kibi-runtime` exports the goal builder as `useCoreModuleGoal`.
  - A Prolog permission error that is not a branch-store lock, an audit-journal lock or a stale snapshot now says what Prolog refused, for example "Prolog refused to redefine module discovery (Already loaded from …); this is a permission_error, not a branch-store lock". The resource is named only when it is a plain atom, and the context message is cut to one line of at most 240 characters. A term whose parts are not plain atoms keeps "Access denied or KB locked".

- da9818c: The firm-edit commit gate now sees every change to code that implements a firm rule: constants and arrow functions, lines only removed from a function, and a function removed together with its symbol record. A note or link added to the rule's document no longer switches the gate off; only a new statement, a new status or a superseding requirement does. A keeps receipt now counts in the pre-edit hooks only for the retry of the edit the same session asked about, so a receipt committed earlier never skips the question in a later session.
  - `kibi check --staged` (and the staged analyzer behind `kb_check`) gates any symbol with an `implements` link to a current firm requirement, whatever its role; attributes `-U0` hunks that only remove lines to the declaration they sit in; and reports a removed symbol record that implemented a firm requirement as `<symbol> in <file> (removed, …)` until a keeps receipt for the removal is staged.
  - The requirement counts as restated only when its statement or status differs from the base commit, or when a requirement the commit adds or edits supersedes it.
  - `kibi review-firm-edit` accepts `"staged": true` to review the code and requirement in the Git index; the gate puts it in the printed input when the file has unstaged edits. It also accepts coarse `.kb/symbols.yaml` symbols with source coordinates (the ones the hooks ask about) and symbols the change removed.
  - Receipt files are named `<symbol>--<hash>.json`, the hash covering the source file and symbol, so long paths no longer fail with `ENAMETOOLONG` and `a b.ts` and `a_b.ts` no longer share a file. Receipts under the earlier `<file>--<symbol>.json` names are still read, and a new review replaces them.
  - The hooks and the CLI read a requirement's statement with one shared reader (multi-paragraph `semantic_text` included), and the hooks find the reviewed code wherever it moved in the file, so a valid receipt no longer reads as stale.
  - Claude Code honours a keeps receipt only when it was recorded after that session asked about the edit; Codex, Cursor and ZCode notify once per requirement per session regardless of receipts.
  - The change-scoped declaration comparison keeps string and regex literals verbatim (so `//` inside a regex is no comment and whitespace inside a string counts), keeps a space where two tokens would join, and only drops blank lines and trailing whitespace for languages without C-style comments, such as Python.

- ca23e5f: The skills now say how to reach `kb_model`, `kb_compile_intent`, `kb_delete` and `kb_prepare_impact_review` when a project chooses the core MCP profile, which does not list them: at each first mention they give the tool's CLI form, such as `kibi model --input -`. The `kibi-usage` interfaces resource names the core profile's tools and how a project chooses it: `KIBI_MCP_TOOLS=core` or `kibi-mcp --tools core` for a session, or `"kibi": { "mcpTools": "core" }` in package.json or `"mcpTools": "core"` in `.kb/setup.json` for a project.
- 6ef8bd9: When `kibi check --staged` refuses a new or changed declaration that no requirement owns, it now prints one block for it instead of four findings for the same cause. The block lists the requirements the rest of the file already implements, each with a paste-ready `kb_upsert` input that links the declaration and its tests, and never picks one. On a test project, one new unowned function went from 3,278 characters in four findings to one 788-character block, and pasting the block's input made the next commit pass.
  - One `[BLOCKS COMMIT]` block per declaration stands for its `symbols_manifest_stale`, `kibi_impact_evidence_missing`, `symbol_semantic_review_needed` and `Traceability failed` findings. It names the candidates in id order, a payload for the first three, the CLI form (`npx --no-install kibi upsert --input -`), the new-behavior path and `git add .kb && git commit`. A type gets a `type-shape` record payload instead.
  - `--format json` keeps every underlying finding and adds `ownerFindings` (`blocks: "commit"`, `symbol`, `file`, `line`, `state`, `typeShape`, `causes`, `candidates`, `payloads`).
  - `kb_upsert` `implementedBy` entries accept `coveredBy` test ids; each becomes a `covered_by` link from the same symbol.
  - `symbol_semantic_review_needed` carries `evidence.symbol`.
  - The `kibi-commit-review` skill describes the block.

- d5b01c4: Host hook fixes:
  - Cursor stays quiet in a workspace that never adopted Kibi: no session-start advisory, no `.kb/` warning, no state written. A window opened on a subdirectory of a Kibi project now belongs to it.
  - Cursor counts in-place shell edits (`sed -i`, `>`, `tee`) as source edits, and the stated-rule note and capture template follow such an edit.
  - Shell edits run through `bash -c "..."` (string or argv form) are counted on every host.
  - Codex keeps edited paths workspace-relative, so the `kb_check` the hook suggests clears its Stop reminder after an edit by absolute path.
  - OpenCode counts a rule recorded through the CLI (`kibi record`, `kibi upsert`) or through a Kibi MCP server under any server key, so it no longer asks to record a decision that was recorded.
  - Rule detection no longer reads bug reports ("the bug where users have to click twice"), pasted errors, hindsight ("we should never have shipped this"), indirect questions and single-quoted phrases as a rule.
  - `kb_record` and requirement `kb_upsert` spell out the steps left before `kb_check` passes in the text result, for hosts that show the model only text (Cursor, Gemini CLI).
  - The kibi-usage skill says how to read its resources (`resources/<name>`), and the managed AGENTS.md section points a stated rule at `kb_record`.

- ccda902: The firm-edit receipt is now an MCP tool, `kb_review_firm_edit`, so the MCP catalog has 18 tools. It records the agent's keeps-or-changes verdict on an edit of code that implements a current firm requirement, exactly as `kibi review-firm-edit` does. Before, it was reachable only through the CLI, and an agent that could not run the project CLI had no way to clear the `firm_edit_unreviewed` finding.
  - The `firm_edit_unreviewed` finding names `kb_review_firm_edit` with the exact input to send, and gives `kibi review-firm-edit --input -` as the route without MCP.
  - The Codex, Cursor and ZCode pre-edit notices and the `kibi-decisions` skill name the tool, with the CLI route beside it.
  - The generated `kibi-usage` operation access reference lists it as an MCP tool.

- 03b7db4: A `kb_upsert` that links to an entity the KB does not hold yet is now refused as a rejection that says how to fix the payload, instead of a generic operation failure. `kibi prove` on a selection with no proof-bearing test now reports "no proof-bearing tests selected" and exits 0 even when proof integrations are not configured yet.
  - `kb_upsert` and `kb_validate_upsert` turn the store's missing source or target endpoint into the `RELATIONSHIP_ENDPOINT_MISSING` rejection. The message names the missing entity and its role, and says to create it first or write both entities in the same `kb_apply_plan`. Telemetry counts it as `rejected`, not `error`. A missing entity outside a relationship stays an ordinary failure.
  - `kibi prove` selects tests before it reads `.kb/proof/integrations.json`, so the missing-configuration error appears only when a selected test needs an integration.

- fb98b63: OpenCode now runs the decision hooks the other hosts run. A message that states a rule is noted, and the note and a fill-in `kb_record` capture template are added to the result of the session's first source edit. An edit of code that implements a firm requirement is stopped once with the notice to ask the person first (the same edit tried again goes through; `KIBI_CONFIRM_FIRM_EDITS=0` turns this off). When a session that changed source and recorded nothing goes idle, the plugin sends the capture request once (or the signoff request after requirement writes). Shell in-place edits count as source edits. These need the OpenCode v1 plugin hooks (`chat.message`, `tool.execute.before`, `session.idle`); the v2 plugin API exposes none of them yet, so under v2 these behaviours are off.

  The managed AGENTS.md section now says to ask before editing code that implements a firm requirement and to record the verdict with `kibi review-firm-edit`, so agents without a Kibi plugin learn it before the commit gate refuses the change.

- 2725748: `kibi proof run-steps` now reads proof steps from the `proof/steps` directory by default, with one `<test_id>.json` file per proof-bearing test holding `{test_id, steps}`, and falls back to `proof/steps.json` when that directory does not exist. Adding a test's steps no longer edits a file every other branch also appends to, so parallel branches stop conflicting on it. A steps file whose `test_id` differs from its file name is refused. A project with both `proof/steps/` and `proof/steps.json` is refused with a message naming both, so a half-finished move never runs only some tests. Only regular `*.json` files whose name does not start with a dot are step files (a macOS `._*` file or a folder is skipped), and a directory with no step files says so. The optional argument (now `[steps-source]`) accepts either a directory or a JSON array file. Existing projects keep working unchanged; to move one, write each entry of `proof/steps.json` to `proof/steps/<test_id>.json` and delete the old file.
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

- 0f2ab5b: Agent hooks: rules written as list items or with emphasis (`- Never log API keys`, `**Never** ...`), or after phrases such as "also", "let's", "remember to", "need to" and "may never", read as rules again. Descriptions ("tokens currently never expire, and always have been stored"), "never mind", "never-ending" and "always a pleasure" no longer do, and `~~~` fences, indented code blocks, `>` quoted text and questions asking to be told something are skipped.

  The rule capture template now carries the `## Context` and `## Source` sections kb_check asks of a new requirement and says a scenario and test come next. Claude Code no longer counts a `kb_upsert` dry run as a recorded decision. Cursor delivers the capture template with the first source edit of a rule session instead of the second. Sessions without a session id no longer share one set of markers forever: a new session starts afresh (on Claude Code, unless it resumes or compacts the last one), a session without an id that has been idle for two hours ends at the next prompt, and markers of sessions untouched for a week are removed at session start.

- 9836469: A store restored from a snapshot under a graph whose journal file name is too long now moves its triples to the short graph when it is opened, instead of writing new triples to the short graph while the old ones stayed in the long one. `kibi storage compact` now reports an error when no snapshot could be written, instead of reporting success while the journal kept growing; the journal is kept, so no data is lost, and running the compaction again later is safe.
- da2a7d9: The symbol roles exempt from `symbol-traceability` and `symbol-coverage` (structural, type-shape, config, module) and the extracted kinds that always need an `implements` link (function, class, method, property, accessor) now come from `packages/core/schema/symbol-classification.json`, which generates the `non_behavioral_role/1` and `behavioral_kind/1` facts the checks use, instead of being listed by hand in `kb.pl`. The staged firm-edit gate reads the review states that let a change through from one exported constant. Behavior is unchanged; the sets and constants can now be proved by certificate.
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

- Updated dependencies [69b636f]
- Updated dependencies [7db492d]
- Updated dependencies [36bca6a]
- Updated dependencies [90154bb]
- Updated dependencies [17eb27a]
- Updated dependencies [23e7ed7]
- Updated dependencies [9ec5f72]
- Updated dependencies [c4b98c1]
- Updated dependencies [7309a89]
- Updated dependencies [9836469]
- Updated dependencies [da2a7d9]
- Updated dependencies [b90eb32]
  - kibi-core@0.34.0
  - kibi-plugin-builtin@0.7.0

## 2.32.0

### Minor Changes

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

- 6aa2db2: The bundled skills now teach agents to keep a knowledge base well formed while they work, not only to pass `kibi check`.
  - `kibi-usage` adds "Requirement size and ownership": one requirement states one behavior, a broad requirement is split by behavior and never by sentence, `implements` goes on the function that decides the behavior and not on wrappers or adapters that forward to it, a symbol implements at most two requirements, and an agent checks a requirement's fan-out before adding a link instead of picking whichever requirement has room. An `umbrella` tag is kept for real feature-level rules and never added to clear a finding. Reasons come from the person or from history the agent can cite, and an inferred reason stays labelled as inferred. Context names the current owner after a split. A new `resources/kb-quality.md` gives the cleanup order, split, relink and reason recipes, and the review questions zero findings does not answer. The description now names KB quality work and the review findings so hosts load the skill for it.
  - `kibi-traceability` adds "Ownership precision" with the same owner and fan-out rules, and says to read the unfiltered `kb_check` after link work.
  - `kibi-commit-review` says which requirement a symbol the staged gate lists belongs to, and runs the unfiltered check before committing, so a commit does not push a requirement over the broad review threshold.
  - `kibi-decisions` says a general request such as "clean up the KB" approves no specific statement, reason or retirement, and describes batch approvals.

  This release ships `kibi-usage` 2.48.0, `kibi-decisions` 1.10.0, `kibi-traceability` 2.4.0 and `kibi-commit-review` 1.5.0; the other changesets of this release describe their skill changes without version numbers.

- 37de7f9: Usage telemetry now records a skill loaded through `kibi skills load`, `kibi skills-load`, `kibi skill` with `action: "load"` or MCP `kb_skills`, so later operations in that workspace report `skill_loaded_before`. Before this, only host hooks marked a load. The mark belongs to the workspace root that answered the call: the CLI resolves it from the directory it runs in, and the MCP server uses the workspace it serves (a call routed to another workspace is recorded by that workspace's server), so a server started in a home directory no longer marks every repository below it. A mark counts only for its own workspace root, not for directories below it. Only the workspace path's hash is stored.

  `kibi-usage`: a payload rejected twice with a typed error is not resent; the agent fixes the rule and field the error names, or follows `nextActions`. The relationship direction table adds `requires_predicate`, `requires_rule`, `assumes`, `depends_on` and `exempts`, and explains `relationship_source_mismatch`.

- a32763c: Requirements that Kibi cannot compare are no longer let through unexamined: a requirement whose rule claims stay unmodeled is blocked against every current requirement it pairs with until the claims are modeled or a checkable verdict settles the pair.
  - `related-requirement-unmodeled` now covers `ontology_gap` and `ambiguous` rule claims as well as `missing` ones, and pairs requirements through a shared subject as well as a `relates_to` edge, in either direction. It no longer requires the other requirement to be modeled with strict facts.
  - New requirement property `pair_reviews`: a verdict on a pair (`no_conflict` with `separated_by`, `interacts` with `resolved_by`, or `conflict`) keyed by the claims it covers (`claim_key`), so it goes stale when an unmodeled claim it does not name appears. A `payload_hash` on a claim is accepted and ignored. A verdict counts only while a `relates_to` edge links the pair. `resolved_by` names a scenario either requirement is `specified_by`, a fact either links, a third current requirement, or a `condition` or `exception` claim key of either, never the two requirements themselves. A `conflict` never settles a pair. On a pair with a must or firm requirement, a verdict whose `origin` is missing or not `kind: human`, or that sits on a requirement an agent wrote, counts only with `origin.approved_by`.
  - One finding per requirement and problem: it lists the requirements the claims pair with (the first 8, then how many more), so a subject shared by many prose requirements no longer floods `kibi check`. The finding also names a `pair_reviews` `with` that is no current requirement (a misspelled id settles nothing), and a `missing` claim whose role states no rule (model it, set it to `ontology_gap` with a reason when no predicate can state it, or review it; `nonlogical` is accepted only for `rationale`, `example` and `subjective` claims). An `interacts` verdict whose `resolved_by` names one of the pair itself, or something that is not a current requirement, a scenario or fact either links, or a condition or exception claim of either, is told which entry was rejected and why.
  - The domain rules follow the KB schema: `claim-subject-missing` and `claim-subject-undefined` apply from schema 16, and the pair semantics from schema 18; below 18 the earlier `related-requirement-unmodeled` rule still runs.
  - KB schema 18: `kibi migrate` writes nothing for this step (a verdict is a judgement Kibi does not make); it reports how many current requirements have unmodeled rule claims and points to `kibi check` for the pairs.
  - The proposition plan no longer suggests `kb_upsert` as a way around the contradiction review.
  - `kibi-usage` and `kibi-decisions` explain how to model or review a reported pair and that a person approves an agent's verdict.

### Patch Changes

- 2b978c6: A requirement a person approved now needs evidence. Until now only a firm requirement got a default evidence floor, so an agent's requirement that a person approved (`origin.approved_by`) without stating `firmness` had no floor at all: `kibi check` passed it at `asserted` or `unverified`, while the `evidence-floor` suggestion told agents that approval was what made a requirement need evidence. This is KB schema 15: run `kibi migrate --yes`.
  - `evidence-floor`: with no `required_evidence` and no `firmness`, `origin.approved_by` gives a requirement the `tested` floor. Coverage rows report it with `evidenceFloor.source: approval`. An explicit `required_evidence` still wins, and an explicit `firmness: default` or `exploratory` keeps an approved requirement without a floor.
  - `kibi migrate` (KB schema 15) records `required_evidence: asserted` on every current approved requirement that has no passing proof path, the same way the schema 11 upgrade did for firm requirements, so an upgraded repository passes `kibi check`. Each pin sits in the requirement's front matter: remove it once the requirement has an end-to-end proof. Requirements whose proof has passed keep the `tested` floor and are listed.
  - New blocking check rule `agent-requirement-unapproved-implemented`: a current `priority: must` requirement an agent wrote (`origin.kind: agent`) that production symbols implement must be approved by a person (`origin.approved_by`) within 14 days of being written. The age comes from authored data only: `origin.recorded_at` (every `kb_upsert` write records it), else a `created_at` the requirement's front matter states. A requirement with neither counts as older. The `created_at` sync fills in for a document without one is not read, so the verdict is the same on a fresh clone, in CI and after `kibi sync --rebuild`. Have a person review it and record the approval, or fix or downgrade the requirement. The rule reads `priority` the way coverage does, so `p0-must` counts as must here too.
  - `kb_upsert` writes a `created_at` passed in `properties` to the entity's front matter instead of keeping it only in the store, and `kibi sync` re-imports a document whose authored `created_at` changed (before, only `kibi sync --rebuild` picked up the edit).
  - `kibi report` and `kibi check` say when a floor comes from an approval. The `kibi-usage` skill's evidence floor section describes the approval floor and the new rule.

  Migration: after `kibi migrate --yes`, review the `required_evidence: asserted` pins it added. The upgrade also lists the current must requirements an agent wrote that no person approved and that are older than 14 days by `origin.recorded_at` or `created_at`, or record neither (requirements written by hand with `origin.kind: agent` and no dates, for example). From schema 15 `kibi check` fails on each of them that production code implements, so have a person review them and record `origin.approved_by`, or lower their priority. Run `kibi check` to list the implemented ones.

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

- 9d5aac1: `kibi-usage` 2.48.0: the split recipe now records a `pair_reviews` entry for each pair of children that share a subject, with the claims of both and `origin.kind: agent`, and says that a verdict on requirements that are neither `must` nor firm needs no approval. The size guidance says review findings are listed in `kb_check`'s `qualityDiagnostics`, not in `violations`, so zero violations does not mean a finding is cleared.
- Updated dependencies [2b978c6]
- Updated dependencies [69652cc]
- Updated dependencies [d03f778]
- Updated dependencies [a41e366]
- Updated dependencies [a32763c]
  - kibi-core@0.33.0

## 2.31.1

### Patch Changes

- Depend on kibi-core 0.32.1, which carries the `retired-owner-only` fix for mixed past owners.
- Updated dependencies [e4145f7]
  - kibi-core@0.32.1

## 2.31.0

### Minor Changes

- 8263dea: A project can now read the KB of another repository it depends on, such as a library or a service it calls. Declare the repository and a tag, branch or commit in `.kb/dependencies.json`, pin it with `kibi deps lock`, and reads named with `kb` (MCP) or `--kb` (CLI) answer from that repository's own KB at the pinned commit. The dependency's KB is a read-only copy in a shared cache outside the repository: it never mixes with the project's KB, never slows its own checks, and can stay on an older KB schema (6 or later) until its owners upgrade.
  - New `kibi deps lock [names...]` (with `--update`), `kibi deps fetch` and `kibi deps status`. The lock file `.kb/dependencies.lock.json` records each commit and its KB schema; `status` exits 1 when a dependency needs locking.
  - `kb_search`, `kb_query`, `kb_status`, `kb_find_gaps`, `kb_coverage` and `kb_graph` accept an optional `kb` argument; the CLI commands `search`, `query`, `status`, `find-gaps`, `coverage` and `graph` accept `--kb <name>`, and their `--input` JSON routes accept `kb`.
  - Over MCP, a dependency read runs in its own routed child server, so the attached project's server and store are untouched. Write tools take no `kb` argument and refuse a call that names one, so a dependency is never written and a write meant for it never lands in the project's KB.
  - A dependency read ignores `KIBI_BRANCH`, which names a branch of the project, not of the dependency's pinned checkout.
  - The cache lives in `KIBI_DEPENDENCY_CACHE`, else `$XDG_CACHE_HOME/kibi/dependencies`, else `~/.cache/kibi/dependencies`.
  - `kibi sync --quiet` no longer prints the symbol-coordinate refresh line.

- 0a490cd: The MCP server now checks each Kibi operation's input against the same contract as the CLI JSON route. A field the operation does not define is refused instead of being silently dropped, and a value of the wrong type comes back as the coded `VALIDATION_FAILED` error envelope instead of a bare protocol message. Clients that sent extra fields must drop them. kibi-runtime exports `prepareOperationInput` for adapters.

### Patch Changes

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

- 3c6809e: The `kibi-usage` skill now explains reading another repository's knowledge base: the read tools take `kb` to answer from a pinned KB dependency, a dependency is never written, and re-pinning with `kibi deps lock` is asked about first.
- 51a228e: kibi-mcp starts again when kibi-cli is not installed next to it. The server read its telemetry signals from `kibi-cli/telemetry-details`, but kibi-cli is only a development dependency of kibi-mcp, so a project or global install of kibi-mcp alone failed at startup with `ERR_MODULE_NOT_FOUND: Cannot find package 'kibi-cli'` (and with `ERR_PACKAGE_PATH_NOT_EXPORTED` beside an older kibi-cli). kibi-runtime now exports `operationTelemetrySignals`, and kibi-mcp reads it from there, from the same bundle that raises the operation's errors, so MCP telemetry also recognizes a rejected write by its class.

  Packing a package now fails when its published files import another package by name that is not in its `dependencies`, `peerDependencies` or `optionalDependencies`, and the release contract installs kibi-mcp without kibi-cli and checks that it answers `initialize`.

- c6d1600: A `Kibi-Impact: none` line never changed the result of `kibi check --staged`, so it is no longer parsed or documented, and the `kibi_impact_override_missing_rationale` diagnostic is removed. A behavior edit is cleared only by staged evidence or by a `.kb/symbols.yaml` that covers every declaration of the file. An entity document that quotes the declaration now counts as staged evidence instead of being dropped.

  Behaviour change: the diagnostic id `kibi_impact_override_missing_rationale` no longer exists. The bundled `kibi-commit-review` skill drops the audited no-impact section.

- 2b7ede7: A requirement whose behavior no longer exists can now say so: set `status: retired` with a `retired_reason`. Until now `closed` meant both "done and still valid" and "retired", so a retired requirement without a successor kept being served as governing by search, hooks and every current-intent check. A retired requirement stops governing, and `kibi check` makes sure nothing current is left hanging off it. This is KB schema 14: run `kibi migrate --yes`, then review the requirements it suggests retiring.
  - New requirement status `retired`, with the required field `retired_reason`. `kb_upsert` refuses `status: retired` without a reason. A retired requirement is out of proof scope ("requirement is retired"), listed under `notGoverning` by `kb_search`, and treated as retired by `symbol-owner-superseded` and the context check.
  - New blocking check rule `retired-reason-missing`: a retired requirement must state why.
  - New blocking check rule `retired-owner-only`: a current fact, scenario or test whose every owning requirement is retired must be relinked to the current owner, archived (`status: deprecated` for facts and scenarios) or deleted (tests).
  - `kibi migrate` (KB schema 14) lists every `closed` requirement that nothing supersedes and whose own source says it was retired (its proof exemption, title, body or a `historical-status:` tag) as a `req_retired_status_suggest` review action. Approving one by id sets `status: retired` and a `retired_reason` quoting those words. Kibi never retires a requirement on its own.
  - `kibi migrate` now suggests `retired` instead of `closed` for requirements with the legacy statuses `deprecated` and `rejected`, and `kb_upsert` lists `retired` instead of `deprecated` as a requirement status.
  - The `kibi-usage` skill explains when to retire a requirement instead of closing it.

- Updated dependencies [0087d57]
- Updated dependencies [d65ab84]
- Updated dependencies [3d41cbb]
- Updated dependencies [644b209]
- Updated dependencies [2b7ede7]
  - kibi-core@0.32.0
  - kibi-plugin-builtin@0.6.0

## 2.30.0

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

- 2924762: Every Kibi release now has one release version, such as `2026.11.0`, that names its exact package set. `kibi --version` prints it next to the CLI version (`Kibi 2026.11.0 (kibi-cli 2.41.0)`), the MCP server title names it, and `kibi doctor` gains a "Kibi release" check that warns when installed Kibi packages come from different releases. The release also declares its compatibility versions (KB schema, operation result protocol, plugin API), so compatibility questions no longer depend on individual package versions.
  - kibi-core ships `release.json`: the release version (`YYYY.M.N`, counting releases within a month), every publishable package's version, and the compatibility versions. `releases/history.json` keeps every release.
  - `bun run version-packages` assigns the next release version, patch-bumps kibi-core when no pending changeset does (so the manifest always ships), and rewrites the manifest and history. `bun run release:check` (CI and the publish workflow) fails when a package version drifts from the manifest.
  - The publish workflow creates a `kibi@<release>` GitHub release that lists the package set, with `release.json` attached.
  - `kibi doctor --format json` carries the manifest under `runtime.release`. A local pack stamped `<version>-dev.<suffix>` counts as its base version.
  - Relationship shards are now read in file-name order on every filesystem, so readers and removal plans no longer depend on directory listing order.

- Updated dependencies [b12a8cf]
- Updated dependencies [64a1563]
- Updated dependencies [5d33486]
- Updated dependencies [43cf20f]
- Updated dependencies [8e858fb]
- Updated dependencies [2924762]
- Updated dependencies [ac907ed]
- Updated dependencies [85cc4d9]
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
  - kibi-core@0.31.0
  - kibi-swipl@1.0.2
  - kibi-plugin-builtin@0.5.6

## 2.29.0

### Minor Changes

- 8e6f606: New bundled skill `kibi-provable-code` for writing code that implements a requirement.

  It teaches general design practices that make code easier to review, test and replace and that also let Kibi prove claims exactly: state each decision once as data, name dependencies and configuration keys literally, read configuration at one boundary, keep deciders pure with effects at the edge, make states and transitions explicit, name failures, and declare routes, middleware and schemas in one place. It draws the line between a good refactor and a change made only for the tool (no duplicated constants, unrolled loops or dropped proof files), says when dynamic code is the design (plugins, serialization, registries, dependency injection) and how to fence it, and treats generated and vendored code as a boundary: mark it, change the generator input instead of the output, prove claims over the input and the hand-written wrapper, and cover the output with tests. It also says what to do when a source read is refused for a computed name, dynamic import, reflection or eval.

  `kibi-usage` and the OpenCode guidance point to the new skill.

- 8a7f08d: Source proofs read PHP, C, Bash and Terraform/HCL files through `kibi-plugin-treesitter`, each exact or refused with its place.
  - **PHP**: imports, calls, environment reads, first arguments, thrown errors and property values (array keys, named arguments, property and constant defaults). Class names resolve through the namespace and `use` imports and are written with backslashes (`App\Mail\Mailer::send`); function names are lower case. An unqualified call inside a namespace is kept only after no project file that opens PHP code (`vendor` included) declares that function in the namespace. `getenv`, `$_ENV`/`$_SERVER` subscripts, `env()`, `Env::get` and `filter_input(INPUT_ENV, ...)` are environment reads; dynamic calls and classes, `eval`, `$$name`, `$GLOBALS`, Reflection and stream-wrapper includes refuse. Numbers are compared by value, `define()`, enum values and array writes are property values (a promoted constructor parameter refuses); in a merge the last literal wins, and duplicate keys, later unread operands, writes through references, `unset`, key-rebuilding functions and property hooks refuse.
  - **C** (`.c` and `.h`): imports, calls, environment reads, first arguments and designated initializer values. Macros the file defines are expanded (a function-like one only where `(` follows); conditional macros, `#`/`##`, symbol-renaming pragmas, trigraphs and `#if` blocks that add members refuse, and an `#include` refuses until Kibi finds that the header defines none of the macros the file uses, other than plain upper-case constant-like ones, no function pointer it calls and no `asm` or symbol alias. Calls through function pointers, `environ`, getter-like unknown functions, a three-parameter `main` and inline `asm` refuse. `property` reads initializers only.
  - **Bash** (`.sh`, `.bash`): imports (`source`, with the script-folder idioms resolved), calls, environment reads and first arguments. A variable the script expands but never sets is an environment read, and one it sets only on some paths refuses. `~`, `test -v` and array-index arithmetic read the environment too. Commands behind `sudo`, `env`, `timeout` and similar wrappers are read; the first arguments `xargs` and `find -exec {}` supply, runners Kibi cannot name, `eval`, `sh -c`, `trap` code, `/proc/*/environ`, alias and prompt code and commands held in variables refuse. A `$0`-relative `source` refuses while another project script sources the file.
  - **Terraform/HCL** (`.tf`, `.hcl`): literal values of an attribute or object key (`extract: property`). Strings keep their blanks and numbers are exact decimals. Values that need evaluation, computed and duplicate keys, `merge` with an unread later argument and `jsondecode`-like functions refuse, and so do a Terragrunt `include` block, any `override.tf`, `*_override.tf` or `.tofu` file in the folder, and a folder Kibi cannot list.

  Values evaluation may drop or convert are refused rather than read: HCL conditional branches, selected collections, `coalesce` arguments and typed variable defaults; PHP slots passed to functions that may take them by reference; C initializers in macros, unions and struct-field calls; Bash commands named at run time and arithmetic on values that are not certainly numbers.

  `kibi init` and `kibi doctor` now suggest the plugin and the matching pack for source proofs in these languages too, and member matching splits PHP names at `\`; for PHP, `excludes` also refuses a member that differs from an excluded item only in letter case. kibi-usage 2.42.0 describes the new languages.

### Patch Changes

- 1ab386d: Kibi now leaves generated code to its generator. `kibi doctor`, `kibi init` and `kb_plan_bootstrap` no longer ask for grammar packs because of files a tool generated, and the commit gate no longer asks for requirement links on regenerated code. A repository whose `tree-sitter init`, protobuf or bindgen output adds Rust, C++ or Python files no longer needs those packs, unless its KB actually points at one of those files. A project can also turn down a single pack with the new `kibi.declinedLanguagePacks` list in `package.json`, and the doctor line now says which languages a pack is wanted for.
  - Files marked `linguist-generated` or `linguist-vendored` in `.gitattributes`, or opening with a generator marker (`@generated`, `Code generated ... DO NOT EDIT`, `auto-generated`), count toward a pack only when a tracked KB file names them (a symbol's `sourceFile`, a proof contract's `files`). The doctor line counts the skipped files and marks a language kept only for the KB as "generated, used by the KB".
  - `kibi.declinedLanguagePacks` (validated by `kibi-plugin-sdk` as `kibi-lang-*` names) stops every pack suggestion for that language. Sync and the staged check treat its files as files no plugin reads: coordinates by text match, and a whole-file review instead of the missing-pack block. A generated file whose pack is missing gets the same review. The staged check takes the declined list from the committed configuration, so a pack declined in the same commit as a source change in its language counts from the next commit.
  - `kibi check --staged` no longer asks for requirement links on symbols of generated TypeScript or JavaScript files, and no longer warns `staged_file_ownership_missing` for generated files. A file counts as generated when the commit's base marks it: a `package.json` `kibi.generatedPaths` glob (new; `!` patterns mark a path hand-written), `linguist-generated`/`linguist-vendored` in `.gitattributes` (read from the base tree, `linguist-generated=false` respected), or a generator header in the committed version. A generated file that `.kb/symbols.yaml` names, and symbols that already carry a requirement link, stay fully checked. The output lists the exempted files.
  - When source proofs are suggested next to symbol-only languages, the line names which languages are for proofs and which for symbols only, and every pack named has its files listed.
  - The `kibi-bootstrap` skill (3.19.0) asks about each offered grammar pack and records unwanted ones in `kibi.declinedLanguagePacks`.

- 4187218: Rust source proofs read `#[cfg(...)]`-gated code instead of refusing the whole file. Every gated item is read as if its build compiled it, so an `excludes` or `subset_of` claim holds in every build:
  - A name that gated items bind in several ways (`#[cfg(unix)] use std::process as p;` next to `#[cfg(not(unix))] use mycrate::process as p;`) resolves to each binding, and a getter or macro that is standard in only one branch still refuses.
  - A gated binding may be left out of a build, so the binding of an outer scope (or another crate) is read too.
  - A `cfg_attr` counts as the attributes it applies: `cfg_attr(feature = "serde", derive(Debug))` reads as usual, `cfg_attr(x, tokio::main)` refuses `calls`, and one Kibi cannot split refuses every extract.
  - `#[cfg(test)]` items, and the bindings they make, are still skipped, also with a doc comment between the attribute and the item.

  Files such as tree-sitter's generated `bindings/rust/lib.rs`, whose query constants are `#[cfg(with_*_query)]`, can now be read. The kibi-usage skill (2.41.1) and the proof docs describe the new reading.

- Updated dependencies [8a7f08d]
  - kibi-core@0.30.0
  - kibi-plugin-builtin@0.5.5

## 2.28.0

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

- `kibi telemetry status` shows the channel in effect and where it comes from (`KIBI_TELEMETRY_CHANNEL`, a checkout of the Kibi repository, or an installed package), in the text output and as `channel` and `channelSource` with `--format json`.

- The kibi-usage skill (2.40.1) describes the `must keep true` line of edit snippets as the requirement's modeled claims or its own statement.

- `kibi proof explain` gives the reason for each gap that is really open: a missing_symbol_coordinates gap names the symbols without source coordinates and how to place them, instead of saying that a test which is not end to end does not count. When a proof refutes a claim, explain says so plainly, naming the test, the claim and the violating members, and that uncovered_case and happy_path_only follow from the refutation; the JSON view adds `refutations` and `missingCoordinateSymbols`. The `kibi check` evidence-floor finding for such a requirement says the code breaks the claim and adds `refutations` to its evidence. Gap codes are unchanged.

- `kibi migrate --apply-safe <hash>` takes the plan hash directly, and the plan preview prints the exact command to apply its ready automatic actions. When the plan changed after it was printed, nothing is applied and the error says so, gives the new hash and lists what changed (actions added, removed or changed state, and whether the KB snapshot, workspace files, branch or config moved). A plan still applies only with its current hash; `--approved-plan-hash` keeps working.

- `kibi coverage`, `kibi find-gaps` and `kibi graph` (and the MCP `kb_coverage`, `kb_find_gaps` and `kb_graph` tools) report the branch name in `meta.branch` instead of the hash Kibi uses as the branch store key; that hash is now in `meta.branchStoreKey`.

- Requirement titles that Kibi suggests from a requirement's text end at a real sentence end (a `.`, `?` or `!` followed by whitespace and an uppercase letter, or the end of the text). A dot inside a path, a dotted name, a version or backticks no longer cuts the title, so "The greet function must never call console.log" stays whole instead of becoming "The greet function must never call console", and fact claim text that falls back to the title is no longer cut either.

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

- Updated dependencies [048d1c9]
- Updated dependencies [d958df6]
  - kibi-core@0.29.0
  - kibi-plugin-builtin@0.5.4

## 2.27.1

### Patch Changes

- ce41f02: Agents now keep a signoff in the pull request it approves. The guidance used to time the signoff as an end-of-work step and said only that an agent must never set `approved_by` itself, so agents often opened the pull request first and then carried the person's answer in a separate follow-up pull request.
  - kibi-usage 2.37.0, kibi-decisions 1.5.0 and kibi-commit-review 1.4.0 (and the signoff-views resource) say to ask for the signoff before opening or merging the pull request, and to record the person's answer (their name in `approved_by` or a `*_waiver_approved_by` field, their words in `origin.ref` or `approval_ref`) on the same branch and pull request. Writing down an answer the person gave is not self-approval. A pull request that only carries a signoff, firmness or waiver approval is ruled out.
  - The stop-hook signoff reminder (Claude Code, Codex, Cursor, ZCode) adds the same rule. So do the `agent-requirement-unapproved` check action, the `dimension_unrepresented` repair hint and the waiver lines of `kibi proof explain`.

- Updated dependencies [73a4f67]
- Updated dependencies [9f18c16]
- Updated dependencies [12b468f]
- Updated dependencies [ce41f02]
- Updated dependencies [cd5b519]
  - kibi-core@0.28.0

## 2.27.0

### Minor Changes

- 01c1dbd: The kibi-usage skill (2.36.0) now teaches agents to model the dimension of a quantified claim instead of its verdict. A claim that says every, each, all, at most, exactly, a role, a status or a count is grounded on an integer count or bound, a set or a typed rule over a variable, not on `= true`, so Kibi has something that can vary. The skill tells agents to act on the advisor's unrepresented quantifier or numeric cue, and to try an integer count with `kb_model` (`mode: "requirement"`) before settling for an ontology gap.

  Requirements are now specified by scenarios that carry their inputs. Each scenario sets `expects` and assumes its own `property_value` fact on the grounding's subject and property: a success scenario with an allowed value, at least one rejection or error scenario with a forbidden value, and zero, one and many cases for quantified claims. The skill states that an assumed forbidden value is linked only from the scenario and does not contradict the requirement.

  SkillOpt gains two quantified-claim cases in the rule-lane-modeling family, scored on a non-boolean grounding and on rejection and success scenarios that assume their inputs.

## 2.26.0

### Minor Changes

- f3150b5: `kb_search` can now suggest which requirements a weakly answered question probably means, found by meaning instead of shared words. Install the optional `kibi-plugin-search-hints` and activate `kibi.search-hints.v1` in `replace` mode under `package.json` `kibi.plugins`. When the intent answer abstains or its top score is below 0.44, `queryAnalysis.hints` lists up to ten current requirements (a hit on a scenario, test or fact is shown as its requirement, under `via`) and the text names the first five. Hints never change the ranked results, the answer layer or abstention, and `hints: false` turns them off. On Kibi's own KB, 20 reworded questions found the right requirement 2 times in the top three; with hints it is shown 14 times.
  - New package `kibi-plugin-search-hints` bundles the MIT-licensed potion-base-8M static embedding (about 7.7 MB, int8) with a pure JavaScript tokenizer checked against the upstream one. It needs no network, native code or download, and caches entity vectors in Kibi's runtime directory, rebuilding only entities whose text changed. It is optional and not part of the default install.
  - `kibi-plugin-sdk` adds the `kibi.search-hints.v1` capability and `validateSearchHintsResult`: a provider may name only the entities it was given, at most 20, scored between 0 and 1 in score then id order. `augment` mode is rejected for it.
  - A provider that throws, times out, returns an invalid result or cannot load gives no hints and a diagnostic; the search still answers.
  - `kb_plan_bootstrap` offers `kibi-plugin-search-hints` once the KB holds 50 or more requirement documents. Plugin offers now carry the `mode` to activate them in. The `kibi-usage` and `kibi-bootstrap` skills cover hints and the offer.

  Migration: none required. Without the plugin, `kb_search` answers exactly as before.

### Patch Changes

- 0b82de0: `kibi check` and `kb_check` no longer fail when the check result file can't be used. If the temp folder can't be written, or the engine writes the file somewhere the caller can't read (for example a shared engine started from a sandbox), the engine returns the violations directly, as it did before result files existed.
- a4f7f6b: Exhaustive proofs can now cover a catalog: `domain_source` takes a `field` key, and when the export is a list of records Kibi reads that field of each record as the domain member (an operation catalog's `name`, for example), in TypeScript, JavaScript and Python. A record without the field fails the read, and `field` is accepted only for `kind: exhaustive`.

  Regex and string proofs can now read one field of an object: a dotted `pattern_source.export` such as `BRAND.name` walks the export's fields (object keys, dict keys or class attributes) and names the missing field when one is absent. A proof file that imports `BRAND` counts as importing `BRAND.name`, for exhaustive domains as well.

- 8aea1b0: Source proofs can now prove the order of a list. A set fact with property `precedes` and operator `includes` lists pairs spelled `"A -> B"`; it holds when Kibi's read of the source has both A and B and every A comes before every B, and a failed check names the items that are out of order or missing. JSON and YAML sources take a new `field` key with `select: items`, which reads one key of each list item in document order (for example the `run` command of each workflow step).

  An arithmetic `value_source` export can be dotted (`POLICY.eventLimit`) to read one field of an object export, in TypeScript, JavaScript and Python.

  The kibi-usage skill (2.33.0) documents `field`, `precedes` and dotted exports.

- Updated dependencies [90a4dc1]
- Updated dependencies [ff9ac45]
- Updated dependencies [0b82de0]
- Updated dependencies [542a592]
- Updated dependencies [d0d5fc8]
- Updated dependencies [df9f2d4]
- Updated dependencies [3dbac25]
- Updated dependencies [e5a84fa]
- Updated dependencies [8aea1b0]
- Updated dependencies [239eaf4]
  - kibi-core@0.27.0

## 2.25.0

### Minor Changes

- a84493d: Symbol coordinates no longer cause merge conflicts. `.kb/symbol-coordinates.yaml` is now a local cache that every `kibi sync` derives from source; it is gitignored and never committed. Before, each coordinate record carried a hash of its whole source file, so any two branches that edited the same source file conflicted on it, even when they touched different declarations.

  What changes for you:
  - `kibi init` adds `.kb/symbol-coordinates.yaml` to `.gitignore`. Every `kibi sync` refreshes the cache incrementally, re-extracting only symbols whose source or identity changed, and never rewrites `.kb/symbols.yaml`.
  - The staged check judges symbol evidence by the declaration titles in the staged `.kb/symbols.yaml`. When those titles cover every declaration of a staged source file, that is impact evidence for it, so a body-only edit to a modeled symbol now commits with only the `symbol_semantic_review_needed` warning instead of needing a coordinate refresh staged with it. A renamed or added declaration that `.kb/symbols.yaml` does not list still fails, and the message names the uncovered and stale titles.
  - `kibi check-generated --staged` checks only the `.kb/symbols.yaml` layout and rejects a commit that stages the coordinate cache.
  - Schema 13: `kibi migrate` adds the gitignore entry and removes a committed `.kb/symbol-coordinates.yaml` from the Git index while keeping the local file. Commit the result once; until then `check-generated` blocks commits in repositories that still track the file.
  - The reviewed refresh gate for Python decorator coordinates is retired, since there is no committed coordinate refresh left to review.

## 2.24.1

### Patch Changes

- kibi-runtime and kibi-mcp bundle the same Prolog query fix: a query completes only once SWI-Prolog's whole answer frame has been read, so the MCP server's engine no longer stops reading the Prolog child under Bun.

## 2.24.0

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

## 2.23.0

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

## 2.22.0

### Minor Changes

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

### Patch Changes

- 4f06fd5: The kibi-usage skill (2.27.1) now links the full proof reference to its published page, https://looted.github.io/kibi/reference/proving.html, instead of a repository path that does not exist in the projects using Kibi.
- 03197d8: The kibi-usage skill (2.29.3) lists all seven certificate proof kinds (`exhaustive`, `typecheck`, `arithmetic`, `smt`, `rule`, `state_machine` and `regex`) where it explains which tests reach `proved`.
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
- Updated dependencies [c99f89b]
- Updated dependencies [bcbeebe]
  - kibi-core@0.25.0

## 2.21.0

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

- e421be0: Skills describe evidence levels and floors. kibi-decisions and kibi-bootstrap record an untested firm rule with `required_evidence: asserted` so `kibi check` passes until an end-to-end proof covers it. kibi-traceability and kibi-freshness report `evidenceLevel` and `evidenceFloor` from coverage. The kibi-commit-review staged gate reference lists `kb-consistency` and notes that `evidence-floor` runs only in a full check. The kibi-usage receipt workflow runs `kibi prove` and appends `kibi.proof-receipt.v2` receipts instead of deriving them by hand.
- Updated dependencies [94dc89d]
- Updated dependencies [a71798f]
- Updated dependencies [0d68081]
- Updated dependencies [1fea8f6]
- Updated dependencies [26bfdd6]
- Updated dependencies [b3b3cbd]
  - kibi-core@0.24.0

## 2.20.1

### Patch Changes

- 45036a3: Signoff guidance no longer tells agents to attach `latest.html` as a file. Chat apps (the Claude apps, Slack and most others) show an attached HTML file as raw source or a download, so agents now share the page only as a rendered page, such as a Claude Artifact, and otherwise leave the message text as the whole view. Updates the kibi-decisions and kibi-commit-review skills (1.2.1), the `kibi signoff` page note and the stop-hook reminder.

## 2.20.0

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

## 2.19.0

### Minor Changes

- 5e3541e: Two new bundled skills cover the moments where agents most often went wrong with Kibi.
  - `kibi-decisions` loads when a person states a rule ("must", "never", "from now on"), when a hook asks before an edit to code that implements a firm requirement, when the session ends without recording what changed, or when a request conflicts with a recorded rule. It shows how to read a requirement's firmness and origin, record a person's rule as firm with a reference to their words, supersede a rule with a "Why this changed" section, work through `kb_compile_intent` review candidates, and ask before overriding a firm rule.
  - `kibi-commit-review` loads when `kibi check --staged` or the pre-commit hook blocks a commit, or when preparing a commit or pull-request impact review. It explains the per-file `Detail:` lines, how to add the missing symbols and refresh coordinates, which Kibi files to stage, how to prepare an impact-review record with `kb_prepare_impact_review`, and how merge commits and migration renames are judged.

  `kibi-usage` now points to these skills instead of repeating their detail, and the OpenCode guidance routes rule and commit questions to them.

- 7a3edce: Signoff is now one readable view instead of loose chat text. `kibi signoff` lists the requirements a change adds, rewrites, retires or affects, each quoted with its firmness, origin, scenarios and proof state, and `kibi signoff --questions` numbers the decisions waiting for you next to the recorded rule each one would change or conflict with. The output is a fenced Markdown block for the agent's reply, a self-contained HTML page (`--format html --open`) or JSON, and every run keeps the latest view in `.kb/briefs/signoff/`.

  Claude Code renders the block as Markdown through a new `MessageDisplay` hook (`KIBI_SIGNOFF_DISPLAY=0` turns it off), OpenCode 2 draws it as a framed card with a `/kibi-signoff` command and a toast, and VS Code offers a **Kibi: Show Requirements Signoff** panel that refreshes as the agent updates it. The `kibi-decisions` and `kibi-commit-review` skills now tell agents when to run it.

- 180196c: The requirements signoff view now reads well on every host, not only in the hosts that draw Kibi's fenced block.
  - `kibi signoff` prints plain Markdown by default (`--format chat`): headings, quoted statements and lists that render in any chat window, and in messaging tools for agents whose replies go through one (cloud and project sessions). The path of the self-contained page `.kb/briefs/signoff/latest.html` goes to stderr, so an agent can attach or publish it next to the message. `--format md` keeps the fenced block for the OpenCode terminal card, and `KIBI_SIGNOFF_FORMAT` sets the default per host.
  - After a session writes a requirement, the Claude Code, Codex, Cursor and ZCode stop hooks ask once for the signoff view before the work is reported done, unless `kibi signoff` already ran since. A requirement the agent wrote is put to the person through the view, not retold in the agent's words.
  - `/kibi-signoff` is a new command in Claude Code, Cursor and ZCode.
  - The `kibi-decisions` and `kibi-commit-review` skills (1.2.0) say how to show the view on each host, and `kibi-usage` (2.22.0) points to `kibi signoff` when it says to leave `approved_by` to the person. The OpenCode guidance asks for `--format md` so the terminal card still renders.
  - The Claude Code plugin README shows the `.claude/settings.json` snippet that loads the plugin in cloud sessions.

### Patch Changes

- 140a61c: `kb_model` with `mode: "predicates"` and an explicit `schemaId` now accepts a project-local schema when the claim names the predicate and every one of its arguments. Before, a schema without keywords or examples scored below the applicability threshold and was refused even though the claim stated it directly. When an explicitly selected schema is still refused, the reasons now list which predicate or argument names the claim leaves out.
- 3b43238: The `kibi-decisions` skill now makes a conflict with a recorded rule the verdict of the answer, naming the rule and what it requires before asking the person anything. A stated rule counts as recorded only once its requirement, scenario and `implements` link have actually been written and `kb_check` is clean. After a `kb_compile_intent` plan is applied, the skill makes the new requirement firm with `origin.ref`, gives a must-priority requirement its `specified_by` scenario, and reruns `kb_check` until nothing is reported about it. In the 2026-10-22c SkillOpt campaign the mean rose from 71.33 to 89.5 and hard passes from 16 to 24 of 30. Compile-intent review went from 31.67 to 85.83. One closeout cell dropped from 100 to 90.
- 8493b53: The `kibi-freshness` and `kibi-traceability` skills now spell out the order of Kibi calls the agent should make and how to finish authorized writes.
  - `kibi-freshness` runs `kb_status`, then `kb_query`, then `kb_check` before it answers. Consistency questions run `kb_query`, `kb_check` and then `kb_coverage`, and any unmodeled clause is reported as incomplete analysis rather than consistent.
  - `kibi-traceability` starts with `kb_search`, then runs `kb_query` and `kb_graph`, and ends with `kb_status`. It grounds scenario feasibility in the queried entities.
  - Both skills treat a passing `dryRun` upsert as validation only. They then perform the real write and read it back before the final checks.

  In the 2026-10-21 SkillOpt campaign, on the Claude Code host, the freshness mean rose from 68.67 to 96.67 and the traceability mean from 45.67 to 76.67, with no family regressing. The campaign report is `documentation/evaluations/skillopt/reports/2026-10-21-report.md`.

- 98254ef: The `kibi-traceability` skill now explains which edge belongs on which symbol when linking coverage. A production symbol keeps its `implements` link and gets `covered_by` to its test, and `executable_for` is reserved for a symbol that stands for the test itself. If a real `kb_upsert` is refused after a dry run passed, the skill repairs the same target instead of working around it with a new entity. In the 2026-10-21b SkillOpt campaign the traceability mean rose from 82.33 to 93.17, and executable coverage from 51.67 to 95.83, with no family regressing.
- 0a9c431: Two skills pick up SkillOpt-confirmed guidance.
  - `kibi-usage`: before editing a source file Kibi tracks, the skill runs `kb_search` with that file and then reads each governing requirement by id with `kb_query`. It treats the search answer as discovery only. In the 2026-10-22 campaign the mean rose from 85.5 to 88, and intent consultation rose from 47.5 to 60.
  - `kibi-commit-review`: the skill never reads files under `.kb` directly, even read-only. It reads the governing requirement before deciding what a staged change is, and it sends an authorized write exactly once, after a dry run with the same payload. In the 2026-10-22b campaign the mean rose from 44.67 to 72.67, hard passes rose from 7 to 16 of 30, and security failures (all direct `.kb` reads) fell from 8 to 0.

- 06fb484: The `kibi-usage` skill now limits the consultation before a source edit that keeps the governing rule to two calls: `kb_search` with the file, then one `kb_query`. Status, check and coverage run after the edit. For a modeling task, the skill spells out the full order: the exact `kb_query` of the target comes before any `kb_model` call, and the task does not stop at a dry run. In the 2026-10-22d SkillOpt campaign, over 42 cells per arm, the mean rose from 89.64 to 95.95 and hard passes from 33 to 38. Intent consultation went from 50 to 100. Two fact-predicate modeling cells lost an argument (100 to 80).
- 3162508: `kb_upsert` with `dryRun: true` now refuses every payload the real write would refuse, with the same message. Before, a dry run could report a payload valid that the write then rejected: a relationship whose target entity does not exist, a symbol that mixes `executable_for` with `implements` or `covered_by` (in one payload or against links it already has), or an authored document path or format the write cannot use. Such a refusal now comes back as an invalid dry run, and a refusal that carries an error code (for example `SOURCE_PATH_INVALID`) also returns it as `errorCode`.
- 668c332: `kb_upsert` with `dryRun: true` no longer reports a broken installation as an invalid payload. When a module Kibi needs for validation cannot be loaded, the dry run now fails as a tool error that names the missing module, instead of answering "payload is invalid" with no way to fix the payload.
- Updated dependencies [3162508]
  - kibi-core@0.22.5

## 2.18.2

### Patch Changes

- 98b9422: The engine daemon now starts with the same Node.js that runs `kibi` (or `KIBI_NODE_PATH` when set), instead of the first `node` on `PATH`. A host that runs Kibi through Node.js 22 by absolute path no longer gets an older daemon that fails to start. `kibi engine status` no longer hangs on SWI-Prolog 9.0, where the storage status query waited on an interactive prompt. Its `status` field is now the storage status object; before, it was the raw Prolog dict text.
- df68ff3: On Linux, the engine socket directory no longer follows `TMPDIR`. Processes with different `TMPDIR` values (an agent host, the CLI, Git hooks) now find the same engine instead of starting a second one that fails with `store_locked`. `KIBI_RUNTIME_DIR` and `XDG_RUNTIME_DIR` still take precedence, and macOS keeps its per-user `TMPDIR`. When `KIBI_RUNTIME_DIR` names a directory Kibi cannot use (not owned by you, not private to you, or with too long a path), Kibi now prints a warning before falling back to a private directory under `/tmp`; before, it fell back silently. When `kibi engine stop` finds no engine, it now says so instead of "stopped", and names the pid still holding the branch store when there is one.

  The first sync of a new branch no longer accepts staged new requirements without a semantic inventory. The semantic baseline that grandfathers uninventoried requirements now covers only committed sources once another branch of the workspace has synced, so a new branch refuses what its parent branch refuses.

- 7997b6d: When `kibi engine stop` finds the branch store held by an engine it cannot reach, it now names that engine's process instead of its SWI-Prolog child. An engine daemon that fails to attach its branch store (for example with `store_locked`) now stops its SWI-Prolog child and exits, instead of staying alive with no socket. A `store_locked` error now names the process that holds the store, read from its ownership journal: the engine daemon, with its SWI-Prolog child alongside; before, it always said "an unidentified holder".
- 5a4f599: An idle connection to the engine daemon no longer keeps its client process alive. `kibi-mcp` now exits once its input closes, also after tool calls that went through the engine such as `kb_model` analyze; before, it stayed running until killed. A failed `kibi sync` now prints its error once; before, the same error block appeared twice.

## 2.18.1

### Patch Changes

- 25d537e: Symbol coordinate refresh no longer treats `sourceFile` as an unrestricted filesystem path. Absolute paths and `..` escapes are rejected at upsert and refused at read time, so MCP/CLI coordinate refresh cannot probe files outside the workspace.

  Tighten Prolog `sourceFile` typing to `workspace_relpath` in `kibi-core` (and the CLI schema mirror), add `resolveWorkspaceSourceAbsolute` confinement (with realpath checks), and cover the escape oracle with regression tests in CLI and MCP.

- 63e0e1f: The Claude and Codex plugin packages now ship their own license and security policy files, so the terms and the vulnerability reporting route travel with the installed plugin. The tree-sitter analyzer also words one PHP diagnostic without a literal call-syntax example.

  Adds `LICENSE` and `SECURITY.md` to both plugin packages' `files`, rewords the PHP `eval` diagnostic message in the analysis worker, and refreshes the integrity manifest and release approval hashes for the rebuilt worker.

- Updated dependencies [25d537e]
  - kibi-core@0.22.4
  - kibi-plugin-builtin@0.5.3

## 2.18.0

### Minor Changes

- 10c158c: Bootstrap plans now name what to compare for intent claims they cannot model, not only for the claims they plan. A claim left as "Intent claim needs authoring" next to a prose-only current requirement on the same topic gets a `conflict-review:` diagnostic naming that requirement, with an instruction to compare the two when the claim is compiled with `kb_compile_intent` and to report the verdict through `conflictReviews`; the knowledge-source summary and `recommendedActions` count those claims. The pre-commit hook (`kibi check --staged`) now blocks an entity document the commit adds or edits without the body context that full `kibi check` requires (`entity-context-missing`), so a commit can no longer carry an entity `kb_upsert` warned about.

  Migration: commits that add or edit a requirement, scenario, test, ADR or observation fact without body context are now refused by the hook. Entities that already lacked context at the last commit, and entities the schema 8 migration acknowledged in `.kb/manifest.json`, are not blocked, so migration commits and edits to legacy entities keep passing; add a `## Context` section (requirements) or a prose body to new entities.

  A `kb_upsert` refused for a coarse symbol link now returns a coded error (`SYMBOL_GRANULARITY_VIOLATION`) in the MCP error envelope and the CLI JSON route, with the same message; before, only a dry run carried a code. The candidates in that message, and in the hook's `symbol_granularity_violation`, list functions, methods and accessors before properties. `kb_status` `schemaStatus.warning` on a legacy KB without a manifest now says to run `kibi migrate --yes`, matching `bootstrap.nextAction` and `kibi doctor`.

## 2.17.0

### Minor Changes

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

- Updated dependencies [733b5b7]
  - kibi-core@0.22.3

## 2.16.4

### Patch Changes

- 2057e51: A requirement without a proposition inventory that once failed to compile no longer gets stuck. Before, after `kibi sync` reported a requirement file it could not extract (for example an unknown `status`), restoring the exact committed file with `git checkout`, or fixing only its status, made every later `kibi sync` demand a complete inventory for it, while a status-only `kb_upsert` on the same file was accepted and then failed the next sync. Now the restored file syncs cleanly, and `kb_upsert` and `kibi sync` judge such a file by the same rule.
  - `kibi sync` keeps, with each source it cannot extract, the semantic source hash the source last compiled with. When the source compiles again with the same prose, it keeps the legacy treatment; changed prose still needs the inventory, as before.
  - `kb_upsert` of a requirement the store does not hold judges the write by what the last sync recorded for its file: a legacy file that missed the store's first compilation, or one whose prose is unchanged since it last compiled, may be written without an inventory; a file written after the first compilation needs one. A status-only `kb_upsert` that closes a legacy requirement whose status failed the first sync is now accepted, matching what `kibi sync` accepts after `kibi migrate` maps that status.
  - A branch store where an earlier version already recorded such a failure has no record of the prose that last compiled, so that requirement still needs its inventory there.

- 69c9ea7: Non-ASCII text such as `§`, `¶`, `–` or accented letters now keeps its characters when Kibi runs under a POSIX or other non-UTF-8 locale. Before, the store held U+FFFD replacement characters for every non-ASCII byte, `kb_query` and `kb_search` returned them, and the next `kb_upsert` of an entity wrote them back into its authored file, even into fields the write did not touch. Run `kibi sync --rebuild` once after upgrading to replace corrupted text in the store; authored files that a write already rewrote need their text restored by hand.

  The SWI-Prolog child now switches its standard streams and default file encoding to UTF-8 before loading the KB module, one-shot goals travel to it as base64 of their UTF-8 bytes instead of a raw environment value, and Prolog output is decoded with a streaming UTF-8 decoder so a character divided between two output chunks stays whole.

## 2.16.3

### Patch Changes

- d332f57: Fixes found by evaluating search and migration on a test project. A `kb_apply_plan` migration response no longer repeats every remaining review action: on a large KB it went from about 2 MB to a short digest, and the full plan stays one `kb_status`, `kb_check` or `kb_coverage` call away. `kibi migrate` no longer plans a second `kibi sync` that the `kb_status` plan does not have. `kb_search` gives words written in backticks (`canExport(user)`) more weight, so a requirement that names them among other things is no longer dropped, and an unlinked fact that disagrees with a governing requirement's fact now names the fact that holds.
  - After an applied migration, `remainingPlan` is a `kibi.migration-plan-digest.v1`: the merged plan's hash, status, expected snapshots, scope, summary and diagnostics, every automatic action in full, and the other actions counted by code, safety and state. It cannot be applied; the `kibi migrate --apply-safe` summary reads it as before.
  - `kibi migrate` adds `migration-sync` after a schema upgrade only when sources are rewritten or the status plan has no compile or resync after the upgrade.
  - Intent search weighs the tokens of the question's backticked code spans twice in its lexical score, for the whole question and for each clause.
  - An `ungoverned` predicate fact that shares the predicate, namespace and declared key arguments with a governing requirement's fact, with other arguments or polarity, carries `overriddenBy` (`fact`, `requirement`, `claim`), and the answer note names the pair.

## 2.16.2

### Patch Changes

- 445ced0: Bootstrap no longer plans a declared intent claim as a new requirement when it only restates a requirement that is already in the knowledge base. A claim whose statement or excerpt matches an existing requirement's title, its semantic text or one of its sentences (ignoring case, whitespace and punctuation) is counted as already in the KB and names that requirement; a claim that comes close without matching is still planned, with a diagnostic naming the requirement to review. MCP tools that reject their input now return the same error code the CLI does (for example `VALIDATION_FAILED` for a clause that is not a verbatim fragment), in `structuredContent.error`, instead of a plain text failure.
  - `kb_plan_bootstrap`: before planning an `intent` claim, the planner reads every current requirement (`kb:current_req/1`, projected to id, title and `semantic_text`) through the engine it already uses for existing ids, only when intent claims are declared. A normalized exact match of the claim's `statement` or `excerpt` against the title, the whole semantic text or one sentence of it adds an `entity_exists` row with `matchedId`, `matchedBy: "restatement"` and `matchedField`, and the per-source accounting counts it as already in the KB. A token-set Jaccard of 0.8 or more (the entity-context restatement threshold) without an exact match keeps the candidate, adds `possible_restatement:<id>` to its evidence and emits a diagnostic. Requirements are compared in id order, so the plan hash stays stable for the same KB and context.
  - MCP `addTool`: an `InputError` or `OperationError` thrown by a handler (matched by class, or by name and an upper-case `code` when bundled separately) returns `isError: true` with a protocol 1 error envelope (`status: "error"`, `error: { code, message, retryable }`) and the text `Tool <name> failed: [<code>] <message>`, matching the CLI JSON route. Errors without a Kibi code still raise `Tool <name> failed: …`.
  - `kibi-runtime` exports `codedErrorOf` and `CodedErrorFields`.
  - Skills: `kibi-bootstrap` 3.14.0 (claims that restate a current requirement count as already in the KB; review "closely restates" diagnostics before approval).

- d960810: A file with no linked symbols is no longer read as a file no rule covers. Before such a file is edited, the Claude Code and Codex hooks name the current requirements whose titles share the file's path words, and a `kb_check` scoped to the file reports the same candidates, so an agent changing `coach-dashboard.html` is pointed at the coach inbox requirement instead of concluding there is no knowledge-base impact. Agents are also told that recording the behavior a change adds is part of finishing it and needs no permission.
  - `kibi-agent-core`: new `requirement-candidates` module (`pathTopicWords`, `rankRequirementCandidates`, `requirementCandidatesForPath`); `unownedSourceNote` takes the candidates, says that no link does not mean no rule, and drops candidates rather than exceed the snippet budget.
  - `kibi-cli`: an impact-enabled `kb_check` emits `source_file_unowned` (`info`, non-blocking) for each file in `sourceFiles` that no manifest symbol links to a requirement, including files Kibi does not extract symbols from (HTML templates), with `evidence.candidates`. The unlinked-symbol `symbol_semantic_review_needed` suggestion now says recording the behavior needs no permission.
  - `kibi-claude`, `kibi-codex`: the unlinked-file edit note names candidate requirements. The Claude Code session-start context no longer says unlinked files get no context, and says recording new behavior needs no permission; ZCode's session-start context says the same.
  - `kibi-usage` skill 2.19.0: record new behavior without asking; confirm the candidates an unlinked-file note names.

- Updated dependencies
- Updated dependencies [fcae317]
  - kibi-core@0.22.2

## 2.16.1

### Patch Changes

- a26ba8c: A firm requirement or ADR can no longer be reworded in place by an agent. `kb_upsert` refuses to change its title, statement or ADR body, or to lower its firmness, unless the write cites new words from the person who owns the rule, and `kb_check` reports the same change made directly to the file. Context sections, tags, status and links stay editable, and superseding with a new firm decision still works as before.
  - `kb_upsert` (dryRun and `kb_apply_plan` steps included) rejects an in-place claim change of a current firm decision without a new `origin.ref` (or `approval_ref` on a requirement): `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its <fields> in place`.
  - New canonical `kb_check` rule `decision-firm-edited` compares current firm decisions with `HEAD` and blocks a changed claim that cites no new human words; it reports nothing outside a Git checkout or before the first commit.
  - A requirement's claim is its title, its `semantic_text` (or the statement its body derives); an ADR's claim is its title and body. Lowering firmness or replacing the origin with an agent's counts as a change.
  - `kibi-usage` skill 2.18.0 tells agents not to edit firm decisions in place; the `firmness` input schema description now states the origin-derived default and the edit rule.

## 2.16.0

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

## 2.15.2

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

- 79c843e: `kb_query` can now return a requirement's prose. Entity rows carry only front matter, so an agent that found a stale sentence in a requirement's body had no way to read it before rewriting it. Passing `includeBody: true` with an `id` returns the authored Markdown body of that entity, which `kb_upsert` `document.body` replaces.

  Technical summary: `kb_query` accepts `includeBody` (boolean, default false), refused without `id`. The answer gains `body: { id, path, text, truncated? }`, read from the entity's authored `.md` source inside the workspace (front matter stripped, cut at 32 000 characters); `text` is null for entities without such a document. The text content appends the body. The `kb_query` output contract and the frozen MCP tool-list fixtures include the new field and property.

- a484fa4: Fixes five places where Kibi accepted input it could not handle later, or reported more than it should. A schema 8 migration no longer writes a requirement file that `kibi sync` cannot read when the requirement body contains Markdown table separator rows or a horizontal rule. `kb_upsert` now refuses an update that would leave a current requirement without a complete proposition inventory, so the failure shows up at the write and not at the next sync. `kb_compile_intent` and `kb_model` reject supplied clauses that do not occur in the prose instead of turning them into propositions over unrelated text, `must-priority-coverage` no longer reports retired requirements, and applying a plan that is not ready says what its status is and how to fix it.
  - Schema 8 `semantic_text` pin: `sliceFrontmatter` accepts only a whole `---` line as the opening and closing frontmatter delimiter. `withTopLevelField` writes a value containing `---` as a double-quoted scalar with every second dash of the run escaped (`\x2D`), so a reader that splits on any `---` still finds the frontmatter intact, and it splits and parses the written document again, returning `null` (the pin is skipped with a reason) unless the frontmatter and body read back unchanged.
  - `kb_upsert` on a stored requirement also checks the proposition-complete boundary on the stored status, prose and ledger with the payload's fields on top, which is how the authored file will read after the write. A write that makes an inventory-less requirement current, or changes the prose sync checks, fails with `Proposition-complete ingestion failed: <id> would be written as a current requirement without a complete proposition inventory (...)` and names `kb_model` mode `analyze` with the requirement's id, or superseding it. A requirement that was already current with the same prose keeps accepting updates. The `kibi sync` failure for a requirement with no inventory now points to `kb_model` mode `analyze` with its id, or superseding it, because `kibi migrate` re-derives only inventories that already exist.
  - Supplied `clauses` must be verbatim fragments of the prose (whitespace may differ); otherwise the call fails with `VALIDATION_FAILED` naming each clause. The `clauses` descriptions in the `kb_compile_intent` and `kb_model` input schemas say so. A clause the prose does not contain never gets a length-based slice of the prose as its span.
  - `must-priority-coverage` (`coverage_gap/2`) skips requirements that another requirement supersedes, that have a retired status (`deprecated`, `superseded`, `archived`, `removed`, `deleted`, `rejected`), or that are `closed` without the `implemented` tag.
  - `kb_apply_plan` on a plan that is not ready keeps the message `only ready plans may be applied` and adds the plan's status and the remedy: resolve `ontology_gap` and `missing` propositions or write the requirement with its inventory contract for `needs_resolution`, resolve the contradiction for `blocked`, supply context for a bootstrap plan in `needs_context`.

- 526a585: `kb_search` answers no longer hide a requirement's clauses: a governing requirement lists up to eight linked facts, the fact the question matched first and the constrained subject last, and when facts are left out it says how many and gives the `kb_query` that lists them all (`moreFacts`). Before, the list stopped at four facts in stored order, so a requirement's newest clause could vanish from the answer with only `truncated: true` to show for it. Questions that name a code identifier or a file now match on the words that matter: `canExport` is read as "can export", and a path the call also passes in `sourceLocations` no longer dilutes the question. `kb_model` mode `predicates` names the stored decisions a proposed rule would contradict even when no `requirementId` is given, and its relationship plan's `logicClaims` manifest now includes the requirement's stored clauses.

  Technical summary: `buildSearchAnswer` sorts each governing requirement's fact links by matched-seed rank, then grounding links (`requires_*`) before `constrains`, keeps `SEARCH_ANSWER_LIMITS.factsPerRequirement` (8), and sets `moreFacts: { count, ask }` when the limit or `fitSearchAnswer` cuts facts. Intent search splits camelCase identifiers into words (entities keep the joined token too) and removes the `sourceLocations` paths from the query text before tokenizing and lexical candidate loading; the repository gold set is unchanged (recall@3 0.909, abstention precision and recall 1). `handleKbSuggestPredicates` runs `candidateDecisionConflicts` whenever no hash-bound plan exists, appends the conflicts to the text summary, and merges the stored `logic_claims` into `logicClaims` and `relationshipPlan.logicClaims`. The semantic advisor reads `text_ref` as prose only when `semantic_text` is unset, so a reference such as `intake/batch-4` no longer raises a numeric-cardinality signal. `kb_search` text adds a rephrasing hint on abstention and points contradiction questions at `kb_check` `domain-contradictions` and `kb_model` `decisionConflicts`; `kb_model` mode `analyze` puts the claim-key drift warning in its text; the predicate-shape error names `kb_model` mode `predicates` instead of the catalog name. `kb_graph`, `kb_find_gaps` and `kb_coverage` drop mtime-only stale reasons whose content matches the compiled hashes, as `kb_status` already did. kibi-runtime and kibi-mcp are bumped because they bundle and serve the CLI operations.

- a580285: The first commit after `kibi migrate` moves a legacy knowledge base into `.kb/`, and the pre-commit hook used to refuse it with one `symbol-coverage` violation per manifest symbol, because every moved file looked new. `kibi check --staged` now compares a moved knowledge file with its committed content at the old path, so the commit is judged on what it changed inside those files, not on findings they already had. Records the commit adds or edits are still checked, and full `kibi check` still reports the older findings.
  - `captureStagedSnapshot` builds the staged base with `renameResolutionBase`: for each rename Git detects whose old path is outside `.kb/` and whose new path is the same kind of canonical knowledge file (an entity document into the `.kb/` lane of the same name, or `symbols.yaml` / `symbol-coordinates.yaml` onto the canonical file), the base tree carries the old content at the new path and drops the old path. The snapshot lists them as `renameResolved`.
  - Staged symbol-manifest evidence already reads its baseline from the snapshot base, so `changedEntityIds` after a pure move contains only the records the commit rewrote, and `symbol-coverage` runs only for them. The `minLinks` ownership gate for changed source symbols is unchanged.
  - The staged output starts with `Baseline: HEAD with N staged knowledge rename(s) into .kb/ resolved ...` when the rename base was used, and a commit with nothing left to judge says `No staged changes beyond the resolved renames.` A staged merge commit's note is now also printed when no source symbols changed.
  - Renames inside `.kb/`, renames into a different lane and edits to files that were already canonical are compared with HEAD as before.

- Updated dependencies [a484fa4]
  - kibi-core@0.22.1

## 2.15.1

### Patch Changes

- f45465a: `kb_model` mode `analyze` with the `id` of a stored requirement now warns when the analyzed prose drops a clause the stored ledger has grounded. Before, analyzing a requirement's title while its stored `semantic_text` was worded differently returned a clean receipt, and only the `kb_upsert` that followed failed with `modeled proposition claim_keys must match logical grounding target claim_keys exactly`, with no hint which key or fact was involved. Now the receipt's `warnings` carry a `Claim-key drift against the stored ledger` entry naming the stored modeled clauses the analysis no longer states, the facts that ground them, the clauses the analysis adds, and the remedy (keep the stored `semantic_text` wording, re-ground the facts with the new keys first, or supersede). The proposition-complete error itself now lists the modeled keys no grounding fact declares and the grounding facts whose keys the ledger dropped, with the same remedy, so a write refused for this reason explains itself.

  Technical summary: `storedLedgerDriftWarning` (new `semantic-advisor/stored-ledger-drift.ts`) loads the stored requirement through `loadEntities`, compares its `semantic_inventory` entries with `status: modeled` against the receipt's propositions and reads the `requires_property`/`requires_predicate`/`requires_rule` targets with their `claim_key` in one Prolog query; `executeSemanticAdvisor` calls it only when `id` is given for a `req`, over `context.prolog` or the lazy `ensureProlog`, and treats an unreadable store as no warning. `groundingClaimKeyError` appends `claimKeyMismatchDetail` to the exact-match error. The `kibi-usage` skill (2.16.1) recipe for changing a grounded requirement's text says to analyze with the requirement's `id` first. kibi-runtime and kibi-mcp are bumped because they bundle and serve the CLI operations and the skill.

- c533144: The schema upgrade in the `kb_status` / `kibi status` migration plan now declares everything `kibi migrate --yes` writes: coarse symbol links it marks `legacy-link` and the other source rewrites appear as their own actions with their own files, and `.gitignore` is listed on the upgrade itself. Approving the upgrade without those actions is refused instead of rewriting files the plan never named, and the apply result now says what the migration changed. `kb_upsert` of a non-decision entity with `firmness` now names the field, and pre-schema-9 knowledge bases are told that the schema upgrade acknowledges existing supersedes.
  - `buildActionsFromStatus` takes a `planSchemaUpgradeSources` planner; `kb_status` passes the schema 6 migration fragment (the planner `kibi migrate` uses), so actions such as `symbol-legacy-link-mark` (bound to the `.kb/symbols.yaml` hash), `entity-origin-backfill` and the lifecycle repairs join the plan and `schema-config-upgrade` depends on them. While the upgrade still moves legacy knowledge or waits on an operator, it lists `.kb/` and explains why in `evidence.sourceRewrites`.
  - `migrateCommand` returns a run summary built from the audit record; `kb_apply_plan` uses it for the upgrade's `actionResults[].detail` (schema versions, legacy-link marks, origin backfill, lifecycle repairs, whether `.gitignore` changed). `updateGitIgnore` reports whether it changed the file.
  - The migration audit record stores the pre-run schema warning as `preMigrationWarning` instead of `warning`.
  - The `supersedes-reason-missing` suggestion adds a sentence on KBs whose manifest is below schema 9.
  - Upsert validation rewrites AJV's `must NOT be valid` for type-restricted fields into `<field> is only valid on <types> entities`.

## 2.15.0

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

- df1a59b: `kibi doctor` no longer calls a pre-commit hook you wrote yourself (husky, lefthook, a shell script) a "legacy template" and tells you to run `kibi init`, which never touches such hooks. It now checks that the hook runs both `kibi check-generated --staged --changed-only` and `kibi check --staged`, and when it does not, its remediation names those commands and the new `kibi init --print-hook pre-commit`, which prints a copy-paste snippet and writes nothing. The snippet finds a project-local `kibi` the same way the managed hooks do, so it works where a bare `kibi` call would fail; `kibi init`'s message for a skipped hook points at it too. `kibi-runtime` now rebuilds itself before packing, so locally packed tarballs no longer ship a stale runtime.

  Technical summary: `init-helpers` exports `MANAGED_HOOK_NAMES`, `isManagedHookName` and `hookDelegationSnippet(hook)`, which reuses the template's `KIBI_BIN` resolver, propagates each command's exit status, and keeps the template guards (`post-checkout` branch checkouts only, `post-rewrite` rebases only). `kibi init --print-hook <hook>` returns before any repository resolution or write and rejects unmanaged hook names with exit 1. Doctor classifies a hook without `# BEGIN kibi-managed` as custom: pre-commit passes only when uncommented commands invoke both gates (`kibi`, `npx kibi`, `node_modules/.bin/kibi` or `"$KIBI_BIN"`), post-rewrite when one runs `kibi sync`; managed hooks keep the existing template checks. `packages/runtime` gains `prepack: npm run build && verify-package-contract kibi-runtime`, the contract verifier checks the runtime's `dist/index.js`, `dist/engine-daemon.js` and `dist/skills`, and `scripts/pack-packages.ts` resolves a relative `--destination` against the caller's directory instead of each package directory. Docs cover local dogfood packing (CONTRIBUTING), pnpm 11 `minimumReleaseAgeExclude` for `kibi-*`, and delegating from husky/lefthook hooks.

- c619886: After upgrading to a Kibi CLI whose entity schema changed, `kibi status` / `kb_status` reports each branch store compiled by the older CLI once as stale with `compiler_changed`; `kibi sync`, or applying the freshness plan's automatic resync, clears it. The status migration plan now covers that reason with its automatic `freshness-resync` action instead of a review action, so `kb_apply_plan` can clear it even when it is the only stale reason (before, the plan had nothing automatic to apply). A `kb_upsert` dry run or write of a fact no longer returns a semantic advisor receipt that minted a claim key from the fact's title and reported it as missing; the fact's own derived `claim_key` stays in `normalizedPreview` and the write's `claimKey`.

  Technical summary: `buildActionsFromStatus` plans the automatic `freshness-resync` (`kibi sync`) for a `RESYNC_REASON_CODES` set (the mtime source codes plus `compiler_changed`) and skips those codes when it emits per-reason review actions; `MTIME_SOURCE_REASON_CODES` and status reporting are unchanged. The upsert path runs the semantic advisor and the proposition-complete ingestion boundary only for `req` payloads (`analyzeUpsertSemantics`): a dry run of any other entity type returns `semanticAdvisor: null` and its write result omits `semanticAdvisor`, while requirement receipts, warnings and the contradiction-check readiness are unchanged.

- f82d4f5: Migrating an older knowledge base now needs fewer manual steps: `kibi migrate` marks coarse symbol links as `legacy-link` whatever the schema version, using the same rule as `kibi check --staged`. It offers review actions you can approve by id to map legacy requirement statuses such as `accepted` and to drop grounding links whose claims are no longer modeled. Moved files that Git does not track yet compile on the next `kibi sync`. Legacy copies left beside `.kb/` are removed when identical and otherwise named precisely (stale symbols subset, generated coordinates, ambiguous symbols manifest, real conflict), and `kibi doctor`, `kibi migrate` and the migration plan now report the same finding.

  Technical summary: The legacy-link pass shares `narrowerSymbols` with the staged granularity diagnostics, runs in every migrate path and is planned as the automatic `symbol_legacy_link_mark` action (`symbol-legacy-link-mark`), bound to the symbols manifest hash and listed among the source-rewrite actions. `semantic_inventory_rederive_drop_grounding` is a hash-bound `review` action that re-derives the inventory and removes only the orphaned front-matter grounding links; it applies only through `--approved-action`, and sync stays fail-closed. `req_status_vocabulary_map` carries the suggested status and the latent inventory drift; when drift exists the re-derive action depends on it. Migrate writes pending-source receipts for moved untracked files (Kibi never stages them), and parity violations with `untrackedSources` collapse into one `untracked_knowledge_sources` review action. `planLegacyStorageMigration` reports `removals` and classified `conflicts`, no longer falls back to `documentation/symbols.yaml` when the legacy lanes sit under another folder, and the migration plan evaluates legacy storage even after the legacy config is gone. The `kb_apply_plan` description and contract fixtures mention the approvable review actions.

- 9f2eff3: `kb_upsert` with `dryRun: true` no longer warns that an existing requirement "has no body context" when its document already has a `## Context` section and the payload sends no `document.body`. The dry run now judges the same document body the real write preserves, so its warnings match what the write (and `kb_check`) report.

  Technical summary: `executeValidateUpsert` resolves the authored document the write would update (`canonicalSourcePath` with the stored entity, under the same source-first conditions as `executeUpsert`) and passes it to `entityContextWarnings` as `targetPath`; `upsertDocumentBody` reads that path when no `document.body` or `document.path` is supplied, because the preview entity's `source` is the runtime marker. The written-path argument becomes an options object `{ writtenPath, targetPath }`.

- 0019f9e: `kb_upsert` on an existing Markdown entity no longer reformats front matter it did not change. Before, any update re-serialized the whole block: unquoted timestamps gained `.000Z`, quoting changed, flow lists such as `tags: [a, b]` became block lists and `links` were re-indented, so a one-field update produced a noisy diff. Now only keys whose value changes are rewritten (new keys are appended), and every other line keeps its authored bytes.

  Technical summary: `renderEntityDocument` in `source-authoring.ts` splits the existing document with `frontmatterBlock`, computes the keys the upsert sets (`entityFrontmatterUpdates`, unchanged rules: no runtime timestamps, `source` or relationship keys; `type` and a derived `semantic_text` are still written), and `patchFrontmatter` splices each changed key over its source range from a `yaml` `parseDocument` (a value equal under either the YAML 1.2 core or the js-yaml reading counts as unchanged; a changed flow collection stays in flow style). A front matter block that is not a plain block mapping, or has parse errors such as duplicate keys, falls back to the previous full render. New documents render as before.

- Updated dependencies [e9b50db]
- Updated dependencies [5ad4319]
  - kibi-core@0.22.0
  - kibi-plugin-builtin@0.5.2

## 2.14.4

### Patch Changes

- 38a6051: Upgrading a knowledge base that still has a legacy `.kb/config.json` no longer loses migration steps. Before, `kibi init` on such a repository (which `kibi doctor` recommended) and the plan path `kibi migrate` → `--apply-safe` both wrote a latest-schema manifest first, so migrate reported "was 8", skipped every legacy step (including the schema 8 `context_missing_tag` acknowledgement and the legacy-link marking) and left `kibi check` blocked on missing context; init also seeded an empty `.kb/symbols.yaml` that then blocked the move with "destination exists". Now init leaves the manifest and symbols manifest to `kibi migrate --yes`, migrate starts from the legacy version, and doctor sends you to migrate instead of init. `--apply-safe` no longer fails a resync on the requirement an inventory re-derivation in the same plan would fix, the manual inventory review gives an input that `kibi model` accepts, and the apply result prints as a short summary unless you ask for JSON.

  Technical summary: `kibi init` skips `createManifestFile` and `ensureSymbolsManifestFile` when `readLegacyKbConfig` finds a config. `kibi migrate` writes the baseline manifest for `initializeMissingConfig` only without a legacy config or moves, and starts from the lower of the manifest and legacy `schemaVersion` while the legacy config is present. `applyLegacyStorageMigration` records the source schema version (raised to the latest after the schema steps) and treats an empty `symbols: []` stub destination as replaceable. After a move, migrate warns when moved files are untracked by Git, since sync compiles tracked sources only. The workspace migration plan makes `freshness-resync` and `branch-store-compile` depend on the source-rewrite actions, and blocks them (evidence `blockedBy`) while a `semantic_inventory_review` is open. That review now carries the re-derived `contract`/`contractHash` in its evidence and tells the operator to fix the requirement file directly, with a `{mode, type, id, text}` analyze input that passes the `kb_model` schema. Doctor recommends `kibi migrate --yes` for a missing manifest beside a legacy config and prints legacy-storage blockers with a keep-the-current-copy resolution; the plan's blocked storage instruction no longer tells you to keep the `.kb/` copy unconditionally. Table-mode `--apply-safe` prints the outcome, one line per action and a remaining-plan summary instead of the full JSON.

## 2.14.3

### Patch Changes

- c11f6a6: `kb_model` mode `predicates` no longer plans an unlinked predicate fact for a claim the requirement does not state, and it recognises a grounding that was worded differently. When the stored requirement's proposition ledger has no entry for the text, the action is now `extend_requirement` with an empty `applyPlan`, and a warning says to extend the requirement's prose first. When the requirement already links a predicate fact with the recommended candidate's `canonical_key`, the action is `keep_existing_grounding` and `existingGrounding[].matchedBy` reports the match, instead of `provide_argument_bindings` or a pointless `replace_grounding` swap. When no hash-bound plan ran the contradiction analysis, `decisionConflicts` and a warning name the stored decision facts (with their requirements) a complete candidate would contradict, before any write. `kb_upsert` returns the `claimKey` it stored for a written fact that carries `claim_text`, so a writer without a dry run learns the derived key without a `kb_query`. Two further plan defects are fixed on the way: the hash-bound plan of a requirement with several ledger claims now keeps the stored `logic_claims` manifest and merges the new claim into it, where before `kb_apply_plan` refused the plan with a proposition-complete error, and a predicate fact planned from a project `predicate_schema` in a namespace now carries that `predicate_namespace`, where before `kb_check` reported `predicate-schema-conformance` for the written fact.

  Technical summary: `existingClaimGrounding` reads `canonical_key` beside `claim_key` and labels each row with `matchedBy`; the decision block reads the stored requirement contract once, derives a `ledgerState`, and gates `apply_requires_predicate`, `relationshipPlan` and the hash-bound plan on the ledger carrying the claim; `candidateDecisionConflicts` queries the decision-conflict rules (`kb:decision_signatures`, `kb:decision_req_fact`, `kb:bind_key_arguments`, `kb:effective_decision`) for the candidate tuple when `plan` is null; the `kb_suggest_predicates` contract adds the two actions and `decisionConflicts`; `UpsertPayload` adds `claimKey`; the `kibi-usage` skill (2.15.4) explains the new actions; `groundingPlan` merges the stored `logic_claims` into the requirement step; `predicateSchemaFromEntity` and `schemaForCandidate` keep `predicate_namespace`, and `buildPredicateApplyPlan` writes it on the planned fact. kibi-runtime is bumped because it bundles the CLI operations and the skill that kibi-mcp serves.

- e653c1d: The `ask` call on a predicate fact in a `kb_search` answer now reproduces that fact's own tuple instead of naming the predicate alone: pasted, `kb_query` returns the fact and only the facts sharing its key arguments (`has_role(alice, admin)` asks `where: { user: "alice" }`, a `permission_rule` asks by actor, action and resource), where before it returned every fact of the predicate. The `predicate_schema` catalog now gives a built-in schema such as `permission_rule` the id that `kb_model` accepts as `schemaId` (`FACT-SCHEMA-PERMISSION-RULE`) together with `stored: false`, so an agent is no longer told `id: null` and no longer looks up an entity that does not exist; project schemas carry `stored: true`.

  Technical summary: `buildSearchAnswer` resolves the schema of each linked or ungoverned predicate fact (project `predicate_schema` of its namespace and name, else the built-in signature) in the round trip that loads the linked rows, and `factDetail` builds `where` over the schema's `key_arguments`, else the argument named `subject`, else the first argument, with the fact's `namespace` when it is not `default`; a fact without a schema, or whose schema does not fit its arity, gets its full positional `args`. `kb.pl` gains `builtin_predicate_signature/3` (catalog id and argument names of a built-in decision predicate), which `discovery.pl` uses for the catalog row and `ask_schema_dict`; every schema row carries `stored`, and the `kb_query` text summary marks a built-in row as not a stored entity.

- Updated dependencies [e653c1d]
  - kibi-core@0.21.1

## 2.14.2

### Patch Changes

- 050c4c0: kibi-mcp 3.9.0 still refused a grounding fact sent with `claim_text` and no `claim_key`, and its `kb_upsert` schema still said `claim_text` requires `claim_key`, although kibi-cli 2.21.0 derives the key. The MCP server loads Kibi's operations from kibi-runtime, which bundles the CLI sources at build time, and kibi-runtime 2.14.1 was built before that change. This release rebuilds kibi-runtime so the derived claim key, the `kibi migrate` receipt and approved-action fixes, and the kibi-usage 2.15.3 skill reach MCP hosts, and bumps kibi-mcp to depend on it.

  Technical summary: release-only change; no source edits. kibi-runtime bundles `packages/cli/src` into `dist/index.js`, so any CLI source change that MCP hosts must see needs a kibi-runtime changeset alongside the kibi-cli one.

## 2.14.1

### Patch Changes

- d668d4c: A workspace copied with its `.kb` directory while another workspace's engine held its store no longer treats that engine as the holder of the copy. The copy carried the `rdf/lock` file and the ownership journal of the original engine, whose pid is still running, so the attach path classified the lock as held by a live process for another workspace. Kibi now recognises a journal written for a different workspace as a copied artifact, breaks it like a dead holder's lock and reports the takeover in `kb_status` notices with the reason `journal belongs to another workspace <path>`. `kibi engine janitor` also reports takeover records older than the 24-hour notice window, and `--apply` deletes them.

  Technical summary: `foreignStoreLockJournalRoot` in `prolog/store-lock.ts` compares the journal's recorded `workspaceRoot` (kb.pl records the attached store directory) with the store being attached, both `realpath`-normalised and reduced to the workspace that owns `.kb/branches/<key>`. It is conservative: a lock file whose pid differs from the journal's, a recorded path that no longer exists (the store may have moved with its holder) or that is the same directory leaves today's behaviour in place. `decideStoreLockTakeover(owner, { storePath })` breaks a foreign journal, and `noteDeadHolderBeforeAttach`, `retryAttachAfterBreakingStaleLock` and the engine's `recoverStaleJournalLock` pass the store path; `classifyStoreLockHolder` and the `store_lock_stale` status reason are unchanged. `sweepStoreLockTakeoverRecords` adds `takeover-record` findings to `runJanitor`.

- b1d003a: Agents working under the Kibi host hooks now have a guide to the snippet that arrives before a read or edit: which line names the governing requirements, which lists the facts the edit must keep true, which tests prove the file, what the one-line follow-up and the unowned-file and unreadable-manifest notes mean, and which `kb_check` call to run afterwards. The modeling cheatsheet also explains where a `claim_key` comes from and how to repair a mismatch instead of editing the clause text.

  Technical summary: kibi-usage 2.15.2 gains a "Reading a hook snippet" section describing the lines `kibi-agent-core/snippets` renders (`Kibi knowledge for …`, `must keep true`, `Decision`, `Covered by`, `Next layer`, the `kb_check` line, `focusUpdate`, `unownedSourceNote`, `unreadableManifestNote`); host skill mirrors are regenerated. `docs/modeling-cheatsheet.md` gains a "Claim keys" section covering derivation from `claim_text`, the `kb_model` sources of the key, the mismatch error and the grounding-target rule.

- 8f3f586: Permission grants written the way product owners write them now model as permission rules. `kb_model` (mode predicates) accepted "may", "can", "is allowed to" and "are permitted to" but rejected "must be able to", "are able to", "have permission to" and "are entitled to" with "required semantic cue absent", so a requirement such as "An admin must be able to read any analysis request" ended as an ontology gap even with complete argument bindings. The semantic advisor now also treats "have permission to" and "are entitled to" as normative clauses, and inferred permission bindings drop the leading article and singularise the resource, so "any analysis request" and "analysis requests" bind the same actor, action and resource key that the allow/deny contradiction check compares.
  - `predicate-applicability.ts`: the permission_rule cue and the normative-intent gate accept `must/shall/should be able to`, `is/are able to`, `is/are entitled to` and `has/have permission to`, including the common-verb form right after the grant.
  - `clauses.ts`: `has/have (no) permission to` and `is/are (not) entitled to` are normative assertions; bare `is/are able to` stays descriptive so stored inventories keep their roles.
  - `predicate-inference-1.ts`: grant and prohibition forms of the new cues bind actor, action, resource and decision; actors and resources lose their determiner and resources are singular.
  - The builtin semantic classifier's permission signal recognises `permitted`, `able to`, `entitled to` and `permission to`.
  - kibi-usage 2.15.1: the deny example shows the singular resource and lists the grant wordings `permission_rule` accepts.

- 5c287fd: `kb_upsert` now tells an agent up front when a production symbol will fail `symbol-coverage`. A symbol upserted with `implements` but neither `covered_by` nor `executable_for` used to come back `valid: true` with no warnings, and the agent only learned from the next `kb_check` that the symbol lacks requirement coverage. The dry run and the write now return a non-blocking warning naming the missing `covered_by` edge, so the agent can add it in the same step; a symbol that already has a stored `covered_by` edge is not warned about.

  Technical summary: `symbolCoverageWarnings` in `operations/mutation/warnings.ts` warns for `type: symbol` payloads whose own relationships include `implements` and neither `covered_by` nor `executable_for`, unless `once((kb_relationship(covered_by, Id, _) ; kb_relationship(executable_for, Id, _)))` succeeds. It runs after the commit in `executeUpsert` (next to `scenarioCoverageWarnings`) and in `executeValidateUpsert` on the validated relationships, so `dryRun: true` and `kibi validate-upsert` return it too. No Prolog rule changes.

- Updated dependencies [1c7ffc3]
- Updated dependencies [8f3f586]
  - kibi-core@0.21.0
  - kibi-plugin-builtin@0.5.1

## 2.14.0

### Minor Changes

- 78e561d: Agents can now ask Kibi precise questions about modeled facts through `kb_query` instead of reading through search results: which permission rules apply to an actor, how many roles a user holds, or what limit a subject property has, with the answer coming from the typed facts the requirements require. The schema catalog (`factKind: "predicate_schema"`), named `where` arguments, suggestions when nothing matches and a `next` call on every answer mean an agent does not need to know the predicate vocabulary or any Prolog up front. `kb_search` answers now show each linked fact's typed claim and the `kb_query` call that asks about it.

  Technical summary: `kb_query` (CLI `query`) accepts `factKind`, `predicate`, `namespace`, `where`, `args`, `polarity`, `scope`, `distinct`, `subjectKey` and `propertyKey`; typed answers return fact rows in `entities` plus a `factQuery` block (mode, schema, distinct, suggestions, warnings, next). The discovery Prolog module gains `ask_predicate_json/9`, `ask_property_json/6`, `ask_schemas_json/5` and `ask_fact_kind_json/4`, invoked only through validated goals. The search answer layer adds `claim` and `ask` to linked predicate, property and subject facts.

### Patch Changes

- fa208f1: When an engine or a `kibi prove` run is killed while it holds the branch store, the next attach now records the takeover, so `kb_status` lists the `store_lock_taken_over` notice and `kibi doctor` reports it. Before, the notice never appeared in practice: the operating system releases a dead holder's lock, so the attach that the takeover record depended on never failed. `kibi doctor` now also reports a takeover on a branch store that is not compiled yet.

  Technical summary: the new `noteDeadHolderBeforeAttach(kbPath)` in `prolog/store-lock.ts` reads the `rdf/lock` file a holder leaves only when it crashes or is killed (SWI deletes it on every detach and halt), classifies its holder (the ownership journal when it names the same pid, else the lock file's pid) with `decideStoreLockTakeover`, and returns a step that writes `<store>/.kibi-lock-takeover.json`; `EngineSession.boot` and the CLI runtime run it only after `kb_attach` succeeds. `recoverStaleJournalLock`, which the daemon and sync run before attaching, records the takeover before it removes a dead holder's `rdf/lock` and now treats an `EPERM` liveness probe as a live holder. `retryAttachAfterBreakingStaleLock` keeps its record for the `store_locked` path.

- 1cee3b0: `kibi proof inspect --update <id>` now says "To add integration '<id>'" when the integrations file does not have that id yet, instead of claiming it would replace an integration that does not exist. An existing id still reads "To replace integration '<id>'".

  Technical summary: `inspectProofEnvironment` picks the verb from `currentIntegrations` and uses the trimmed `--update` id, matching the create-or-update choice `buildProofIntegrationPlan` already makes.

- d973759: The kibi-usage skill (2.15.0) now tells agents to title a symbol after the behavioral member the extractor can find (`ClassName.methodName`, an exported function, or a class). It also explains that linking a coarse file- or module-level symbol to a requirement is refused when the file already has granular behavioral symbols, unless the symbol sets `granularity_reason`, so agents stop retrying refused symbol writes.

  Technical summary: the "Symbol-First Traceability" section of `kibi-usage/SKILL.md` gains one paragraph on `title` and the granularity gate, listing the allowed `granularity_reason` values (`config-artifact`, `module-level-behavior`, `extractor-miss`, `legacy-link`, `test-suite`). Host skill copies are regenerated.

- 1b8d532: A fresh clone with a restored `.kb/` no longer reports every source file stale when its symbols were written by `kb_upsert` into an untracked `.kb/symbols.yaml` that an older Kibi left without a pending-source receipt. `kb_status` now confirms those files against the per-symbol source hashes recorded in `.kb/symbol-coordinates.yaml`, and the next `kibi sync` (including the automatic `freshness-resync` action) compiles that manifest so the store records its content hash for every later clone.

  Technical summary: `confirmSourceNewerReasons` reads the canonical `.kb/symbol-coordinates.yaml` (plus the artifact beside every hashed manifest) even when the manifest's composite hash is absent from `sync-cache.json`; a file with neither cache nor coordinate evidence keeps its reason. Before discovery, `syncCommand` calls the new `adoptUpsertOnlySymbolManifest`: when `.kb/symbols.yaml` is untracked by Git, has no pending-source receipt, declares symbols, and at least one of them is already in the compiled branch store (one entity lookup per id through the engine, stopping at the first hit), it writes the receipt `kb_upsert` writes, so tracked-only discovery includes the manifest. A hand-written untracked manifest whose symbols the store never saw keeps the tracked-only boundary and sync's "stage this file" note.

- Updated dependencies [78e561d]
  - kibi-core@0.20.0

## 2.13.3

### Patch Changes

- 50b7a65: `kb_status` no longer reports a freshly cloned or checked-out workspace as stale just because every file got a new modification time. A source is only reported as newer than the compiled store when its content differs from what the last `kibi sync` compiled, and sources that really changed now come with one automatic `freshness-resync` action (`kibi sync`) that `kb_apply_plan` can run, instead of one review-only action per file with no executor.

  Technical summary: `executeStatus` confirms each `indexed_source_newer`, `knowledge_source_newer` and `documentation_source_newer` reason against recorded content hashes (the store's `sync-cache.json` source hashes, a symbol manifest's composite hash of its referenced sources, or the coordinate artifact's per-symbol `sourceHash`), drops reasons whose sha256 matches and recomputes `syncState`/`dirty` when nothing else remains. `buildActionsFromStatus` maps the remaining reasons to a single automatic `freshness-resync` action (code `freshness_resync`, `kibi sync`), and `applyMigrationAction` runs it through `syncCommand`. The Prolog status module is unchanged.

- 50b7a65: Stopping the engine daemon now releases the branch store cleanly, so `rdf/lock` and `.kibi-lock-owner.json` no longer stay behind after every stop or idle exit, and the idle exit happens on time even after the machine or VM was suspended. When Kibi does take over a lock whose holder died, `kb_status` and `kibi doctor` now say so instead of the takeover being visible only in a detached process's discarded output.

  Technical summary: daemon shutdown runs `kb_detach` after a successful `kb_save` and fsync, then signals the SWI-Prolog child; when the detach did not complete it first gives the child up to 1 s to halt on stdin EOF and run its at_halt cleanup (`PrologProcess.terminate({ graceMs })`, which returns as soon as the child exits). Idle exit uses a wall-clock check (`lastActivityAt`, updated on every request and client close) on an unref'd interval of min(idle timeout, 30 s) instead of a one-shot timer. Before breaking a stale lock, `retryAttachAfterBreakingStaleLock` writes `<store>/.kibi-lock-takeover.json` (`brokenPid`, `reason`, `at`); `kb_status` lists it for 24 hours as a non-blocking `store_lock_taken_over` entry in the new `notices` field, and `kibi doctor`'s branch-store check reports it.

- 50b7a65: Permission statements written with a plain "can", "may" or "are permitted to" ("Coaches can read analysis requests that are not assigned to them.") are now modelled as `permission_rule` facts instead of being rejected as non-normative prose. And an allow and a deny for the same actor, action and resource now contradict: `kb_check` (`domain-contradictions`) and the commit-time check of `kb_upsert` (including `dryRun`) report "Decision conflict on default:permission_rule(coach,read,…)" for the pair.

  Technical summary: the predicate applicability gate accepts bare `can`/`may` modals, `is/are (not) allowed/permitted to` and `permitted`; the semantic advisor's normative-assertion detector accepts only the explicit grant forms (`is/are (not) allowed/permitted to`, `permitted`), so descriptive "can" sentences in existing requirements are not reclassified; the `permission_rule` intent cue, catalog keywords and exact-pattern scorer accept `permitted` and plural `are … to` forms. The built-in `permission_rule` schema declares `key_arguments: [actor, action, resource]`, and kibi-core adds a `req_conflict_witness/3` clause: two `requires_predicate` facts of a decision predicate (the built-in `permission_rule`, or a project schema that declares `key_arguments` and a non-key `decision` argument) that agree on every key argument but whose decisions resolve to allow and deny (a deny decision counts as a denial whatever its polarity) are a contradiction. `docs/inference-rules.md` documents the rule.

- 50b7a65: The kibi-usage skill (2.14.0) now says plainly what moves `proofProven`: only an end-to-end test (by its `verification_scope`) with a fresh passing receipt; unit receipts are recorded but leave the `missing_passing_e2e` gap. Its second-agent recipes now create scenarios with `assumes` links to the facts they rely on, so a new or superseding requirement no longer leaves a "Scenario expects success but assumes nothing" warning. `kibi proof inspect` shows the command each configured integration runs.

  Technical summary: kibi-usage `resources/proof.md` gains a "What counts toward proofProven" section (scope source, unit/integration receipts, the component-scope UI exception, `coverage_depth` following authored status); recipes 1 and 2 of "Second-agent edits" add `assumes` (sent in the scenario's own write) and `expects` only with `assumes`, and re-pointing or closing the old scenario. `kibi proof inspect --json` adds `currentIntegrations: [{ id, producer, command }]` beside the compatible `currentIntegration`, and the text output lists each integration's command. Host skill copies are regenerated.

- 50b7a65: `kb_search` now says when it searched a branch store that was never compiled. On a new branch created without the post-checkout hook, a search used to return only "No intent search results … (abstained)" while the authored requirements sat uncompiled in `.kb/`; it now names the branch, reports the uncompiled store and tells the agent to run `kibi sync` first, the same diagnosis `kb_status` and `kb_check` already gave.

  Technical summary: the `kb_search` payload gains `branch` (the attached Kibi branch or `null`, present whatever the result count) and, when `uncompiledBranchStoreReason` fires, `branchStore: { state: "not_compiled", code: "branch_store_not_compiled", path, detail, remediation }`; the text output appends the same note. The `kb_search` data contract and `docs/mcp-reference.md` list both fields.

- 50b7a65: Symbols that `kb_upsert` adds to the `.kb/symbols.yaml` created by `kibi init` now survive the first compile of a new branch. Before, that file was untracked and had no pending-source receipt, so sync never read it: the branch that wrote the symbols kept them, but a new branch store compiled their `implements`/`covered_by` edges without the symbols, warned about dangling relationships and failed `kb_check` with `source-relationship-parity` violations. The symbols manifest is also written as block YAML instead of one `symbols: [ { … } ]` line.

  Technical summary: `writeSourceForUpsert` now writes the pending-source receipt whenever Git does not track the target file (`git ls-files --error-unmatch`), not only for new or already-receipted files, mirroring relationship shards. Sync's dangling-relationship warning names each missing endpoint and, when the endpoint is declared in an untracked file with no receipt (markdown or symbol manifest), names the file and the `git add` / `kb_upsert` fix; `kb_check`'s `source-relationship-parity` findings carry the same cause in `suggestion` and `evidence.untrackedSources`. Appending to a flow-style `symbols` sequence converts it to block style.

- Updated dependencies [50b7a65]
  - kibi-core@0.19.0

## 2.13.2

### Patch Changes

- 95d4a9e: A migration plan that `kb_apply_plan` refuses no longer looks like a success. Re-applying a proof-integration plan whose `.kb/proof/integrations.json` already exists (or one whose runner config changed since planning) used to return `status: "success"` with `outcome: "reconciliation_required"`, so an agent reading only the status thought it had worked. It now returns an error result (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `MIGRATION_PLAN_REFUSED`, `data.outcome: "refused"` and the refusal reason in the message; nothing was changed and nothing needs reconciling.

  Technical summary: `kibi.migration-apply-result.v1` gains `outcome: "refused"` (with `closeout.taskOutcome: "blocked"`) for an application that applied no action and whose every failure was a `MigrationActionRefusedError`: the proof-integration executor's refusals, predicate-schema-alignment drift and malformed invocations, and an action code with no automatic executor. `reconciliation_required` keeps meaning an action failed without being refused. `toKibiResult` turns a refused migration result into an error envelope with effects `not_applicable`; the CLI JSON route now exits 1 for any error envelope it returns (also a rejected bootstrap plan), and the MCP tool wrapper sets `isError: true` for one. `docs/mcp-reference.md` documents each migration outcome and how `kb_delete` reports an authored-entity refusal (status success, `deleted: 0`, the reason in `errors`); `docs/error-reference.md` adds `MIGRATION_PLAN_REFUSED`; kibi-usage describes both.

- 2e54379: `kb_model` (`mode: "predicates"`) now recognises everyday permission statements. "Suspended users must not publish articles." — the kibi-usage skill's own deny example — returns an applicable `permission_rule` candidate instead of an ontology-gap observation, and so do claims such as "Only editors may approve drafts.". Subject and actor keys derived from plurals are spelled correctly: "coaches" becomes `coach` (not `coache`), "policies" becomes `policy`, and singular words such as "access" or "analysis" keep their final "s".

  Technical summary: the `permission_rule` applicability gate keeps its action-cue list and also accepts a common action verb (publish, approve, assign, view, edit, create, submit, share, complete and similar) when it directly follows the permission modal (`may`, `can`, `cannot`, `must not`, `is allowed to`, …), so a quota such as "Uploads must not exceed 10 MB." still does not read as a permission. Both `singularize` helpers (predicate modeling and the semantic advisor) now share `singularizeToken`: `-ches`/`-shes`/`-sses`/`-xes` drop "es", `-ies` becomes "y", and tokens ending in "ss", "us" or "is" are kept; each helper keeps its existing exceptions. kibi-usage 2.13.0 shows the four-argument `permission_rule(suspended_user,publish,articles,deny)` fact that `kb_model` plans for the fact-lanes deny example.

- f4cc71c: Agents setting up proof now learn up front that a `command` integration is judged as one run: when `kibi proof inspect` proposes the package's whole `test` script, `integrationPlanReason` (also printed in the human output now) says that any failing test in the run fails every proof obligation that names the integration, and how to narrow it. The new `kibi proof inspect --command "<command>"` option proposes that command instead of the detected one, so `kibi proof inspect --update <id> --command "…" --json` can narrow an existing integration to the proof-bearing tests. The kibi-usage proof resource also states that every `required_proofs[].symbol_id` must name an existing symbol entity (create it first) and that `proof_bindings[].source_file` must match that symbol's `sourceFile`.

  Technical summary: `proposeProofIntegration` and `buildProofIntegrationPlan` accept an explicit argv (`--command`, parsed as space-separated words or a JSON array of strings) ahead of the `package.json` test script and the detected runner; a plan built from the package test script appends the whole-run note to its reason. kibi-usage 2.13.0 `resources/proof.md`, `docs/cli-reference.md` and `docs/proving-requirements.md` document the option and the whole-run semantics (the latter no longer suggests an update plan can switch to a native producer).

- Updated dependencies [8599f27]
  - kibi-core@0.18.2

## 2.13.1

### Patch Changes

- c841267: `kb_model` `mode: "predicates"` now treats an explicit `subjectHint` as the planned subject when the requirement is not written yet or constrains nothing: the candidate gets that `subject_key`, `subject_pairing` is computed against it, and the planned predicate fact carries it, so after the requirement is written with `constrains` to that subject fact `kb_check` no longer reports `strict-req-fact-pairing` (previously the plan fell back to the `requirement.subject` placeholder). A `kb_model` parameter that belongs to another mode is no longer silently ignored: the result's `warnings` name it and the parameter to use instead (for example `subjectKey` in mode `predicates` points to `subjectHint`). The kibi-usage skill (2.12.0) updates the "new strict requirement with a predicate grounding" recipe: pass `subjectHint` with the subject fact's key, and send `specified_by` (requirement → scenario) in the requirement's write, not the scenario's.

  Technical summary: `buildSuggestion` (`predicate-applyplan.ts`) computes `subject_key`/`subject_pairing` against `plannedSubjects` (the constrained subjects, else `[subjectHint]` when explicit, else none). `dispatchComposite` calls the new `foreignParameterWarnings`, which lists input keys another route of the composite declares but the chosen route does not, with per-operation equivalents (`subjectKey` ↔ `subjectHint`); they are appended to the routed payload's own `warnings` (strings, or `{ kind: "parameter_ignored", message, nextAction }` for `kb_model_requirement`) and to the text content. Skill mirrors regenerated.

- e0fdbbd: Agents can now configure proof without hand-writing `.kb/proof/integrations.json`. `kibi proof inspect --json` proposes a command integration for the detected test runner and returns a reviewed, hash-bound plan that `kb_apply_plan` (or `kibi apply-plan`) applies; `kibi prove` then runs it. Proof errors no longer point at a bootstrap step that never wrote the file.

  `kibi proof inspect` adds `proposedIntegration`, `contractDefaults`, `integrationPlan` (`kibi.migration-plan.v2` with one `proof_integration_configure` action) and `integrationPlanReason`, and a new `--update <id>` option plans adding or replacing one named integration. The migration applier gains a `proof_integration_configure` executor: it refuses a create once the file exists, refuses an update when the file's hash changed, refuses either when `package.json`, a lockfile or a runner config changed since planning, and validates the result against `kibi.proof-integration.v1` before an atomic write. The `No proof integration configuration` and `integration … is not configured` messages, the `kibi-usage` proof resource and the `kibi-bootstrap` skill (3.11.0, new step 11 proof-integration item) name this route.

- Updated dependencies [ae54c20]
- Updated dependencies [218e55d]
  - kibi-core@0.18.1

## 2.13.0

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
  - kibi-plugin-builtin@0.5.0

## 2.12.0

### Minor Changes

- 6315e95: Bootstrap no longer fills the knowledge base with content-free provider facts. A discovered provider entry whose source states no claim (a source module, a package manifest, a layout root, a test file with no recognized framework) is now a provenance stub: written as `fact_kind: meta` tagged `bootstrap:provenance-stub`, planned after every candidate with a claim, counted apart in the plan, ranked after everything else by `kb_search` (and dropped below its default threshold), never listed as a note in the search answer, and not counted as knowledge by `kb_find_gaps` or `kb_coverage`. On a test project, raising `maxCandidates` to 200 had added 150 such stubs, which then surfaced in search answers; the `over_limit` diagnostic now says how many suppressed candidates are stubs so an operator does not raise the limit for them.

  Technical summary: `providerCandidate` classifies a provider candidate by `data.claim`; `test_topology` sets a claim when it recognizes a framework (and stays an observation), while `source_symbols`, `repo_metadata` and `repo_layout` never do (stubs, `provenanceStubBody`). `selectBootstrapCandidates` puts stubs in a last lane, marks `over_limit` rows with `provenanceStub` and counts them in the diagnostic; `presentBootstrap` adds `candidatesWithClaims`, `provenanceStubs` and `suppressedProvenanceStubs` to `discoverySummary` and reports the stub share in `tldr`. The shared `provenance-stub.ts` helper drives the intent-v1 and legacy rankings (`demoted: provenance stub`, sorted last, intent score times 0.25) and the answer layer; `discovery.pl` skips stubs in `find_gaps_json` unless the tag is requested and reports them as `summary.provenanceStubs` in type coverage. The kibi-bootstrap skill (3.9.0) tells agents not to raise the cap for stubs.

### Patch Changes

- 6315e95: `kb_model` mode `predicates` no longer lets an actor, role or owner be bound to the requirement's subject key. Binding hints offered the subject key for any naming argument, so an agent bound `actor = <subject key>` on a `permission_rule` and got a complete predicate whose actor said nothing the fact's `subject_key` did not already say. Subject keys are now offered only for the `subject` argument and for `entity` arguments; an explicit participant binding equal to a constrained subject key stays unbound with a reason, and when the claim names no participant the hint says so and points to `record_ontology_gap`.

  Technical summary: `predicate-bindings.ts` adds `isParticipantArgumentType` (`actor`, `actor_scope`, `role`, `owner`) and `subjectKeyParticipantReason`, which `classifyBinding` applies to explicit and extracted values through the new `constrainedSubjects` binding context that `buildSuggestion` now passes; the hinted-first-argument shortcut no longer applies to a participant-typed first argument. `buildBindingHints` restricts subject-key examples to `subject` and `entity` arguments and replaces the "or the requirement's subject key" advice with no-participant guidance for participant arguments. `replacementPlan` (K20) now carries `expected.kbCheckAfterStep` listing both `logic-coverage` and `strict-req-fact-pairing` between the retraction and the link, `kbCheckAfterLastStep: []` and `rollbackWhen`, and its instructions and rollback reason state the rollback condition as a `kb_check` that is not clean after the last step. The kibi-usage skill (2.10.0) describes both.

- Updated dependencies [6315e95]
  - kibi-core@0.17.3

## 2.11.0

### Minor Changes

- 89d8b8e: `kb_model` mode `predicates` no longer offers a predicate plan that `kb_check` would then reject. The requirement's subject now binds the argument a schema names `subject` wherever it sits, and for a schema without one (such as `permission_rule`) it is recorded as the planned predicate fact's `subject_key`; a predicate that is not about a subject the requirement constrains stays `provide_argument_bindings` with a hint instead of `replace_grounding` or `apply_requires_predicate`. A value taken from the claim for an actor, resource or other participant that is a long clause (more than three words) is no longer accepted as a binding.

  Technical summary: `buildSuggestion` binds `subjectHint` or the single constrained subject into `argument_names.indexOf("subject")` and adds `subject_key` and `subject_pairing` (`paired`, `unpaired`, `not_required`) to each candidate; an unpaired candidate gets `subject` or `subject_key` in `unbound_arguments`, a `bindingHints` entry (position -1 for `subject_key`) and a warning naming the schema. `buildPredicateApplyPlan` writes `subject_key` on the planned fact when it is known, so `replacementPlan` step 1 carries it. `classifyBinding` treats an extracted value of an `entity`, `actor`, `actor_scope`, `resource`, `owner`, `role` or `component` argument with more than three snake-case words as a placeholder (`clauseBindingReason`), and the hint says why. The constrained subjects are now read even when `subjectHint` is passed. The kibi-usage skill (2.9.0) describes `subject_key` and short participant bindings.

### Patch Changes

- 89d8b8e: `kb_check` now pairs a requirement's subject fact with a predicate that is about that subject wherever the predicate keeps it. Until now `strict-req-fact-pairing` only accepted a predicate whose first argument was the subject key, so a permission rule (`permission_rule(actor, action, resource, decision)`) or any schema with its subject elsewhere was reported even after following a `kb_model` replacement plan exactly. A predicate fact can now say which subject it is about with its own `subject_key`.

  Technical summary: `strict_req_predicate_grounds_subject/2` reads the subject of a `requires_predicate` fact through `predicate_fact_subject_key/5`: the fact's `subject_key` when present, else the argument its project-local `predicate_schema` names `subject` (any position), else the first argument when neither is declared. The `strict-readiness` `contradiction_ready` level uses the same rule, and the pairing suggestions name both options.

- 89d8b8e: An engine daemon left running by another Kibi install, for example one an older `kibi` started from a git hook, no longer serves a newer client. The client now compares the daemon's package versions on connect and stops and replaces a daemon that differs, the same way it already does for a different SWI-Prolog. `kibi doctor` reports the package versions of the running daemon.

  Technical summary: the built version string (`kibi-cli@…,kibi-core@…`, shared from the new `package-versions.ts`; `KIBI_PACKAGE_VERSIONS` still overrides it) is sent by the client on every request and passed to the daemon it spawns. The daemon reports its versions in the `handshake` reply and refuses every other request except `stop` from a client with other versions; `reconcileRuntime` replaces a daemon whose handshake reports other versions (or none, as a pre-change daemon does) and fails with a clear error if the replacement still differs. kibi-runtime bakes the bundled kibi-cli version into its bundles at build time, so a runtime-hosted client and a kibi-cli daemon of the same release agree. `EngineClient.inspectLiveDaemon()` reads a live daemon's handshake without starting one, and `kibi doctor` uses it for the new "Engine daemon" check.

- Updated dependencies [89d8b8e]
  - kibi-core@0.17.2

## 2.10.0

### Minor Changes

- c9dd5f9: Bootstrap plans now write one subject fact per subject key. When claims from different sources (a handoff document and a ticket, say) name the same subject, every requirement links to that one fact instead of each getting its own copy, so `kb_check` no longer reports `subject-key-identity` right after an applied bootstrap and nobody has to merge the facts by hand. The plan lists each shared key in a `subject-key-shared:` diagnostic naming its sources.

  Technical summary: after candidate selection `kb_plan_bootstrap` keeps the first selected subject fact for each `subject_key`, drops the later ones, retargets their requirements' `constrains` links (and the candidates' `relationships`) to the kept fact, and adds every source's `provenance:` tag and a `document.body` listing the sources to it. The transformation depends only on the candidate order, so `planHash` stays deterministic; action `dependsOn` follows the retargeted links. The kibi-bootstrap skill (3.8.0) and `docs/mcp-reference.md` describe the diagnostic.

- c9dd5f9: Built-in predicate schemas now declare the allowed values of arguments with a natural closed vocabulary, so `kb_model` mode `predicates` lists them as `allowedValues` when the claim does not name one and binds them when it does in other words. For example the `trigger` of `commit_action`, `discard_action` and `transition` is one of `escape`, `cancel`, `submit`, `navigation`, `click`, `timeout`, "when the session times out" binds `timeout`, and "must be denied" binds the decision `deny`. A granted permission in a `permission_rule` suggestion is now spelled `allow` (it was `assert`, the polarity, which stays `assert`). Existing predicate facts are unaffected: built-in vocabularies guide suggestions and are not enforced on stored facts.

  Technical summary: new `predicate-closed-vocabularies.ts` declares `argument_constants` and `argument_aliases` for `trigger` (commit_action, discard_action, transition), `decision` (permission_rule, scoped_authorization_rule: allow, deny; `assert` is an alias of `allow`), `policy` (refresh_policy_rule: automatic, manual, on_demand), `decision` (environment_safety_rule: allowed, forbidden, read-only), `operator` (resource_constraint), `unit` (retention_policy: days, months, years) and `action` (coding_standard_rule: use, avoid; lifecycle_rule: archived, deleted, expired). Schema examples use the declared constants. Binding cues map wording such as "denied", "must not", "times out" and "on demand" to their constant, and `inferTrigger` recognizes clicks and timeouts.

- c9dd5f9: `kb_model` mode `predicates` now takes the predicate's subject from the requirement: when `requirementId` names a requirement that constrains a subject fact, the predicate uses that fact's `subject_key`, so the predicate and the subject fact name one subject and contradiction checks see them together. Demo guesses such as `editor.annotation` are no longer applied to a requirement; a requirement without a subject fact leaves `subject` for the agent to bind. `docs/mcp-reference.md` now says that `structuredContent.<field>` paths are shorthand for `structuredContent.data.<field>` inside the protocol envelope.

  Technical summary: `handleKbSuggestPredicates` reads the `subject_key` of every subject fact the requirement `constrains`. With exactly one, it binds the schema's `subject` argument with the new binding provenance `requirement` (applicable like `explicit`); with several, they come first in the subject's `bindingHints[].examples`. `subjectHint` and an explicit `argumentBindings.subject` still win. `inferSubject` takes the requirement context and keeps its keyword heuristics for free text without `requirementId`. The kibi-usage skill (2.8.0) names the `structuredContent.data.bindingHints` path and the requirement-bound subject.

### Patch Changes

- c9dd5f9: `kb_check` no longer reports `strict-req-fact-pairing` on a requirement that constrains a subject fact and grounds its claim through a predicate fact about that subject. Until now the rule only accepted a `requires_property` partner, so every requirement that followed a `kb_model` `replace_grounding` plan was told to add the property back, which would have broken `proposition-complete`. The `strict-readiness` migration diagnostic now reports one readiness level per requirement instead of every lower level as well.

  Technical summary: `strict_req_fact_pairing_issue/3` and the `has_subject` readiness level accept a `requires_predicate` link to a ground `fact_kind: predicate` fact whose first argument equals the constrained `subject_key` (`strict_req_predicate_grounds_subject/2`, the position built-in and project-local schemas use for the governed subject); a predicate about another subject is still reported. Such a requirement counts as `contradiction_ready`. `strict_readiness_issue/3` computes a requirement's level once and compares it, fixing the unbound-level match that also returned `prose-only` and `traceable` for every requirement. Suggestions and messages name both pairing options.

- Updated dependencies [c9dd5f9]
  - kibi-core@0.17.1

## 2.9.0

### Minor Changes

- 5aab5a2: Bootstrap plans no longer turn a whole clause into a subject key. A key such as `support_inbox.update_in_real_time_when_a_new_ticket_is_assigned_to_the_agent_without_a_page_refresh` is now planned as `support_inbox.update_in_real_time`, and the plan diagnostics name the original key so the operator can pick a better name before approving. Two different subjects that would share a shortened key get distinct keys instead of colliding.

  An aspect longer than four words or 40 characters is shortened deterministically: the words before the first clause boundary (`when`, `while`, `for`, `and`, ...) without leading or trailing stop words, then, if still too long, its content words, then the first and last two content words. Each shortening adds a `subject-key-shortened:` diagnostic; a collision between different subjects adds a third segment from the later claim's wording (or a short digest) and a `subject-key-disambiguated:` diagnostic, while claims about the same subject keep sharing one key. One registry per plan covers repository Markdown and declared intent claims. The kibi-bootstrap skill (3.7.0) and `docs/mcp-reference.md` explain how components are supplied and how aspects are derived.

- 5aab5a2: `kb_model` mode `predicates` no longer accepts argument bindings that only repeat a field name, such as `before_event: "before_event"`, or a bare stop word such as `action: "be"`. Those values used to complete a predicate and produce a write plan for a meaningless fact; the argument now stays unbound. When bindings are missing, the response lists each unbound argument with its type and example values so agents can bind from the claim text instead of guessing.

  `classifyBinding` treats a value equal to its own or another argument name (after snake-case normalization) as a placeholder unless the claim itself names it, and treats trivial verbs, articles and filler words as placeholders; `true`, `false`, the schema's declared `argument_constants` and a subject given through `subjectHint` are still accepted. On `provide_argument_bindings`, `structuredContent.bindingHints` gives `argument`, `position`, `type`, optional `description`, `allowedValues` for a closed vocabulary, `examples` from the constants and the schema's examples, the refused `currentValue` with its `provenance`, and a `reason`; the text summary lists them too. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the rule.

- 5aab5a2: The ontology-gap observation that `kb_model` mode `predicates` returns can now be written with `kb_upsert` exactly as returned. Before, every such plan was rejected because it linked the observation to the `review:ontology-gap` tag as if the tag were an entity, and it carried a `claim_key` that made a review note look like a semantic claim. The `replace_grounding` plan is now also directly applicable: its requirement step restates the stored title, status and tags, and the response says why the steps must run in order.

  The gap observation keeps `claim_text`, `value_string` and `text_ref`, drops `claim_key` and the tag relationship, and adds a `document.body` saying that no predicate schema fits and quoting the claim, so schema 8's `entity-context-missing` passes. Semantic-advisor review observations (`review:ambiguity`, `review:keyword-false-positive`, `review:ontology-gap`, `review:nonlogical`) likewise keep their category in `tags` only and carry a body. `replacementPlan` adds a `rollback` step that restores the retracted link if the last step fails, and its instructions note that `kb_check` reports `logic-coverage` between the retraction and the new link. A new MCP stdio test applies both plans through the real server. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the shapes, and `docs/mcp-reference.md` and `docs/error-reference.md` explain that the `rdf/lock` left after a session belongs to the shared engine daemon, which exits after 10 idle minutes.

## 2.8.0

### Minor Changes

- be5d25e: A `kb_apply_plan` call with a plan but no `approvedPlanHash` (or a malformed or mismatched one) now fails the call itself over MCP, also with `async: true`. Before, MCP accepted it, returned a job receipt, and the error appeared only when polling `kb_job_status`. `kb_delete` likewise rejects a call that names both or neither of `ids` and `relationships`, as the CLI already did.

  The MCP JSON Schema to Zod converter now enforces a `oneOf` whose branches are only `required`/`not`/`anyOf`/`allOf` key guards (exactly one branch must match) with the same condition matcher as `if`/`then`; the published input schema gains no top-level `oneOf`. In async mode the server runs the new `preflightApplyPlan` (exported from the CLI operations and kibi-runtime) before returning the receipt: it checks the approved hash, the plan shape and canonical hash, and for a bootstrap plan the branch, KB, workspace and source snapshots. The job repeats every check under the workspace lock.

- be5d25e: `kb_model` with `mode: "predicates"` now tells you what to do with a requirement that is already grounded, instead of answering `already_grounded` for all of them. A grounded claim with no fitting schema gets `record_ontology_gap` and the `review:ontology-gap` observation plan again, one whose schema needs exact values gets `provide_argument_bindings` with the missing arguments, and one with a complete predicate gets the new `replace_grounding` action with its `replacementPlan`. After a bootstrap, which grounds every requirement, the ontology-gap lane is no longer silently skipped.

  `recommendedAction` drops `already_grounded` and adds `replace_grounding`; `existingGrounding` remains the "already grounded" signal. An already grounded claim still gets no predicate `applyPlan` or `relationshipPlan` (a second grounding link fails the proposition-complete rule), but the ontology-gap observation plan and `recommendedPredicateSchema` are returned because an observation is not a grounding relationship. The warning that points at `replacementPlan` appears only when a replacement plan exists. kibi-usage 2.6.0 and kibi-bootstrap 3.6.0 describe the new actions; `docs/mcp-reference.md` documents them.

## 2.7.0

### Minor Changes

- b3eef89: `kibi check` now blocks a requirement whose advisor ledger still has unmodeled (`missing`) propositions when it `relates_to` a requirement that is modeled with strict property or ground predicate facts. Until now such a requirement passed clean: `domain-contradictions` compares grounded facts only, so a new requirement that quietly described different behavior for the same subject was never compared with the modeled one it linked to. The finding names the modeled subject and property keys (or predicate keys) and asks for the missing propositions to be modeled against them, or for a `supersedes` decision.

  New canonical rule `related-requirement-unmodeled` (Prolog, `check_related_requirement_unmodeled/1`) is registered in `rule-registry.json` and runs by default. It follows `relates_to` in either direction, counts only `status: missing` inventory entries, and reports nothing for requirements without a ledger (strict-readiness lane), for ledgers whose assertive propositions are modeled or explicitly classified, for neighbours that model nothing, and once the older requirement is superseded.

### Patch Changes

- Updated dependencies [b3eef89]
  - kibi-core@0.17.0

## 2.6.0

### Minor Changes

- 393f492: Large bootstrap plans no longer fall over when they take longer than the agent's MCP client is willing to wait. `kb_apply_plan` reports progress after every bootstrap action, so clients that reset their timeout on progress keep waiting, and `async: true` returns a `kibi.job.v1` receipt to poll with `kb_job_status` instead of holding the request open. If an apply is still cut off mid-action, `kb_apply_plan` with the journal's `recoveryJournalId` resumes it without hand-editing the journal and reclaims a source lock left behind by the dead process.

  `OperationContext` and `RuntimeOptions` gain an optional `onProgress` reporter (`OperationProgress`, `ProgressReporter` are exported from `kibi-runtime`). The bootstrap executor reports after each applied action; the MCP server forwards reports as `notifications/progress` when the request carries `_meta.progressToken`, and each report also pushes back the server's `KIBI_MCP_TOOL_TIMEOUT_MS`, which then bounds inactivity rather than the whole apply. `kb_apply_plan` accepts `async` (MCP only; it falls back to a synchronous apply when `kb_job_status` is not enabled) and its output contract admits the job receipt. Bootstrap recovery now accepts drift since the last checkpoint only when the journal is still `applying` with an active action that has no result: that action is re-applied, the result notes it, and the journal records it under `interruptedActions`; any other drift is still refused. `acquireWorkspaceMutationLock` takes a `reclaimDeadHolder` option; `kb_apply_plan` grants it only for a bootstrap recovery whose journal is `applying`, moves a dead holder's lock aside atomically, records it under `lockReclaims` in the journal, and keeps failing closed for live, unverifiable, corrupt or legacy owners. Bundled skills `kibi-bootstrap` 3.5.0 and `kibi-usage` 2.5.0 describe progress, async apply and journal recovery, and say never to edit `.kb/recovery`.

## 2.5.0

### Minor Changes

- b350869: Requirements, scenarios, tests, ADRs and observations now have to say why they exist. `kibi check` blocks a current entity whose body has no real context, `kb_compile_intent` requires a `context` for a new requirement, and bootstrap keeps the quoted source excerpt in the entity instead of only on the approval screen. Existing knowledge bases upgrade to schema 8 with `kibi migrate --yes`, which keeps every body byte-identical and only tags entities that lack context `review:context-missing`, recording their ids in `.kb/manifest.json`; the tag is honored only for those ids, so an agent cannot clear the check by tagging an entity itself. Run `kibi sync` afterwards.

  Entity bodies are split into sections by Markdown headings; `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` and `Evidence` headings count as context. A requirement counts only context headings, while scenarios, tests, ADRs and observation or meta facts count all prose. Context needs at least 12 words and a token-set Jaccard similarity below 0.8 against the title (and, for a requirement, `semantic_text`); symbols, flags, events and other fact kinds are exempt. New canonical rule `entity-context-missing` and advisory `entity-context-acknowledged` are registered, and `kb_upsert` (including dryRun) warns about the same finding. `requirementSemanticText` now excludes context sections, and every requirement authoring path writes `semantic_text` explicitly; the schema 8 migration pins it for existing requirements with the previous derivation so claim spans and hashes do not move. `kb_compile_intent` gains `context`, `sourceExcerpt` and `sourceReference` and renders statement, `## Context` and `## Source`; on update it replaces the statement and keeps the existing context sections byte for byte unless new context or source is supplied. `kb_plan_bootstrap` requires `excerpt` for `intent` and `observation` claims and persists it with the source title and reference in the created body. Search snippets come from the first context prose. Bundled skills `kibi-usage` 2.4.0 and `kibi-bootstrap` 3.4.0 document the per-type body contract and say never to invent a reason.

### Patch Changes

- Updated dependencies [b350869]
  - kibi-core@0.16.0

## 2.4.1

### Patch Changes

- 7f08632: Bootstrap no longer drops conditional claims ("If microphone access fails, the editor must ...") or obligations that mention a referent ("... any draft state that refers to it") as `invalid_write`; they become ready requirement candidates. Linking a scenario to an existing requirement with `kb_upsert` no longer requires resending its whole semantic inventory, and a review observation can quote the claim it is about without a `claim_key`. The bundled skills now show how to answer `provide_argument_bindings` from `kb_model` predicates and how to write scenarios from acceptance criteria.

  Technical summary: requirement steps built by `kb_plan_bootstrap`, the `kb_model` requirement path and typed logic plans take each inventory role from the semantic advisor (`advisorPropositionRole`), so the write-time proposition-complete check accepts what Kibi itself generated. The advisor classifies a clause as `definition` only when "means / is defined as / refers to / is called" is the main predicate of a sentence that asserts no obligation; inventories stored with the earlier `definition` role for such clauses still validate. `kb_upsert` on an existing `req` whose payload carries no `semantic_*` or `logic_claims` field and keeps the stored `title` and `text_ref` merges the stored ledger (and the stored `text_ref` when the payload omits it) before validation and writing; a payload that supplies ledger fields or changes the prose is checked as sent. The entity schema, the `kb_upsert` input schema and the Prolog shape check now let an `observation` or `meta` fact carry `claim_text` without `claim_key`; every other fact still needs both. `kibi-usage` 2.3.2 adds a predicate-binding retry example and a review observation payload; `kibi-bootstrap` 3.3.1 makes step 11 write scenarios from acceptance criteria with `assumes` links.

- Updated dependencies [7f08632]
  - kibi-core@0.15.2

## 2.4.0

### Minor Changes

- ec26130: Bootstrap now keeps what the onboarding interview leaves unsettled. Previously every declared claim was treated as intended behavior, and contradictions between sources or open questions had no place in the plan, so they stayed in the agent's own notes and were lost after apply. Now a claim can be marked as an observation or an open question, and conflicts between claims can be declared. Each is kept in the KB as a cited review fact instead of becoming a requirement.

  `kb_plan_bootstrap` accepts `bootstrapContext.intentClaims[].kind` (`intent` by default, `observation`, `open_question`) and `bootstrapContext.conflicts[]` (`claimReferences` of two to ten `{ sourceId, reference }` pairs plus a `note`). Observation and open-question claims become `fact_kind: observation` candidates with the claim's citation evidence and `text_ref: <sourceId>:<reference>`; open questions are tagged `review:open-question`. Each conflict becomes a `fact_kind: observation` candidate tagged `review:conflict` that cites every referenced claim; a conflict naming an undeclared claim is reported in `diagnostics`. Kinds and conflicts are part of `declaredContext` and the plan hash (the default `intent` kind is omitted, so existing plans keep their hash), and the facts go through the same plan-time write validation as every other candidate. The `kibi-bootstrap` skill (3.2.3) updates the harvest, declare and approval steps.

- 44b2d0d: After bootstrap, agents now keep going instead of stopping at a knowledge base that holds only cited requirements. Previously the `kibi-bootstrap` skill ended with "hand off to the normal Kibi workflow" and no instructions, and its rule against direct `kb_upsert` left claims the plan could not write with no way to author them. Now a "deepen" step tells the agent what to author next, in the normal workflow and with the human informed.

  The bundled `kibi-bootstrap` skill is now 3.3.0. A new step 11 ("Deepen") runs after apply and close-out. It loads `kibi-usage` and hands every claim suppressed as `invalid_write` or listed in `sourceOnlySignals` to `kb_model` and `kb_upsert` with its statement and `sourceId:reference` citation. It proposes a scenario from acceptance criteria (`specified_by`) for each persisted requirement, runs `kb_model` with `mode: "predicates"` on each one, and records any undeclared conflict or open question as a `review:conflict` or `review:open-question` observation. The safety boundary now states that the direct-`kb_upsert` prohibition covers the bootstrap plan's own writes, not this post-bootstrap authoring. Step 5 sends unplanned claims to step 11, and the report step is renumbered 12.

### Patch Changes

- 094fcae: Bootstrap now links your declared intent to the code even when you declare many claims. Previously declared intent claims used up the shared `maxCandidates` budget, so with 50 or more claims every symbol, test and repository document Kibi found was suppressed as `over_limit`, and the plan to approve listed hundreds of suppression rows. Now claims sit outside the budget, generic Markdown stays out of claim-driven plans unless you ask for it, and suppressions are summarized as one count per reason.

  `kb_plan_bootstrap` applies `maxCandidates` (default 50) only to discovered candidates, independent of how many declared `intentClaims` are planned, and reports one `N discovered candidate(s) exceeded maxCandidates` diagnostic instead of the old "discovered candidates get no slots" note. `includeGenericMarkdown` defaults to `false` when `bootstrapContext` declares `intentClaims` (a diagnostic states it) and to `true` otherwise; an explicit value always wins, and the input schema no longer advertises a fixed default. `tldr` and a new `Suppressed candidates by reason` diagnostic aggregate `suppressedCandidates` per reason; the full rows are unchanged. The `kibi-bootstrap` skill (3.2.2) updates step 5 accordingly.

## 2.3.2

### Patch Changes

- 564b171: Bootstrap plans no longer drop the intent claims you declared from tracker, wiki or spec sources when the repository has many candidates. Previously the default 50-candidate cap could silently discard every claim from one source, and two markdown lines that restated one rule could leave an approved plan half-applied. Now every declared claim is planned, each source reports how many of its claims were planned, and a plan that plans none of an authoritative source's claims asks for context instead of reporting ready.

  `kb_plan_bootstrap` applies `maxCandidates` only to discovered candidates. Candidates that would rewrite an already-planned entity with different content are suppressed as `duplicate_entity`, and the write-time `claim_key` grounding check now also runs at plan time against planned writes, suppressing mismatches as `invalid_write`. The plan adds one `Knowledge source …` diagnostic per declared source. The `kibi-bootstrap` skill (3.2.1) tells agents to read those diagnostics and no longer advises against `maxCandidates`.

- 1cddf4d: Approved bootstrap plans now apply when the current KB uses a journal generation and revision. A change to that revision still rejects the plan before writing.

  Accept the existing journal snapshot format in bootstrap plan validation while retaining canonical hash, workspace, and live snapshot checks.

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

- Updated dependencies [2a2b2db]
- Updated dependencies [2c6ce25]
  - kibi-core@0.15.1
  - kibi-plugin-builtin@0.4.2
  - kibi-swipl@1.0.1

## 2.3.1

### Patch Changes

- Agents now pick up the `kibi-bootstrap` skill for onboarding work beyond seeding a new knowledge base: reviewing a plan or preview, judging approval readiness, diagnosing a blocked or failed bootstrap, and applying an approved plan. The skill starts every task with `kb_status`, routes review and repair tasks to a read-only preview, and checks before applying that the plan matches the approved one field for field, including `suppressedCandidates`. In paired SkillOpt runs, 10 cells per variant, the new skill scored 95 against 70 for the previous one. It applied approved plans that the previous skill failed to apply, and it had no security failures where the previous skill had two.

  Skill `kibi-bootstrap` 3.2.0 rewrites the frontmatter `description` and the body. Every other frontmatter field and every resource stays the same. The candidate was drafted, evaluated and confirmed on a fresh cohort with the SkillOpt campaign workflow, using the Claude Code target host.

## 2.3.0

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

- 1012d1c: The Kibi MCP server now offers 16 tools instead of 23, so agents load less tool text and pick the right call more often. Skills, prose modeling and upsert validation each moved behind one tool, and the remote SPARQL and job-polling tools are off unless you turn them on. CLI routes are unchanged.
  - `kb_skills` with `action: "list" | "load" | "read"` replaces `kb_skills_list`, `kb_skills_load` and `kb_skills_read`.
  - `kb_model` with `mode: "analyze" | "requirement" | "predicates"` replaces `kb_semantic_advisor`, `kb_model_requirement` and `kb_suggest_predicates`; inputs are unchanged and results carry the routed payload plus `mode`.
  - `kb_upsert` with `dryRun: true` replaces `kb_validate_upsert`: it validates and returns the advisor receipt without writing and reports both write effects as skipped. `kb_upsert` checks its input schema first, so a payload with an unknown field or a wrong enum value now fails with an input error naming the field instead of a `valid: false` receipt; the CLI `validate-upsert` route keeps the lenient preview.
  - `kb_sparql_remote` and `kb_job_status` register only when `KIBI_MCP_OPTIONAL_TOOLS` names them (comma-separated, or `all`). Without `kb_job_status`, `kb_check` with `async: true` runs synchronously.
  - The operation catalog gains composite `kb_skills` (CLI `kibi skill`) and `kb_model` (CLI `kibi model`); the narrower operations and their CLI routes remain. Usage telemetry records the routed operation name, so acceptance metrics are unchanged.
  - Semantic advisor warnings and predicate diagnostics name `kb_model (mode requirement)` and `kb_model (mode predicates)` instead of the removed tool names.
  - Migration: replace calls to the removed tool names as above. The frozen `tools/list` fixtures change accordingly.

### Patch Changes

- 89870c1: Bootstrap now checks its write actions before review and application, so ordinary require/forbid claims can be applied without malformed facts or semantic-inventory failures. Invalid and ungroundable claims remain cited authoring follow-ups; product intent receives priority over repository observations, and excluded or unreadable candidates are reported. Deterministic failures stop in a terminal journal with committed actions listed and guidance to re-plan; interrupted writes still recover.

  Encode polarity as an `eq` boolean `true` comparison with a require/forbid modifier in the shared strict builder, retaining existing stable IDs. Add writer-schema and semantic-inventory preflight, per-claim extraction diagnostics, task-list normalization, selection accounting, and terminal failure reporting through CLI/MCP status and result envelopes.

  Migration: KB schema 7 makes `strict-fact-shape` a blocking canonical check. Run `kibi migrate --yes`, then `kibi sync`. The migration rewrites legacy polarity-only property facts to the typed boolean encoding while preserving IDs, polarity, relationships, and document bodies. Other malformed strict facts require explicit correction; they are not treated as proof.

- Updated dependencies [89870c1]
- Updated dependencies [9ab84a4]
- Updated dependencies [352d5a0]
- Updated dependencies [d25a626]
- Updated dependencies [a037b53]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
- Updated dependencies [1012d1c]
  - kibi-core@0.15.0
  - kibi-plugin-builtin@0.4.1

## 2.2.0

### Minor Changes

- f93dcdd: Bootstrap no longer learns only from the code. The agent now starts with a short interview: it asks where product intent already lives (issue trackers such as Jira or YouTrack, wikis, specs, decision logs), which sources are authoritative or stale, and reads them through its own connectors. The bootstrap plan records those sources and the intent claims harvested from them, so each requirement taken from a ticket or page cites it and the citation is part of the approved plan hash. Kibi still never contacts those sources itself.
  - feat(cli): `kb_plan_bootstrap` / `plan-bootstrap` accept `bootstrapContext.knowledgeSources` (id, kind, title, locator, authority, optional connector) and `bootstrapContext.intentClaims` (statement, sourceId, reference, optional excerpt). Both are normalized into `declaredContext` and bound into `planHash`. Grounded claims from authoritative or supporting sources become `req` candidates with `sourceKind: intent_claim`, citation evidence, and `text_ref: <sourceId>:<reference>`. Ungroundable claims become authoring follow-ups, stale sources are suppressed with `stale_knowledge_source`, and claims citing undeclared sources are reported as non-blocking diagnostics. A `needs_context` plan without declared sources asks for them.
  - feat(skills): `kibi-bootstrap` 3.1.0 leads with the source interview before planning; the MCP `/kibi-bootstrap` prompt and the Cursor and ZCode commands follow it.
  - docs: README, landing page, quick start, and install guide lead with a copy-paste agent setup prompt; manual installation moves behind a toggle.

## 2.1.0

### Minor Changes

- 7aa1471: Kibi can now run without a hand-installed SWI-Prolog. It looks for an explicit `KIBI_SWIPL` executable first, then the tested SWI-Prolog build shipped in the new `kibi-swipl` platform packages, and only then `swipl` on `PATH` (9.0 or newer). `KIBI_SWIPL=system` skips the bundle. `kibi doctor` now reports which runtime was chosen (source, path, version), checks that every required library loads, and explains which platform package to add when the bundle is missing. A running Kibi engine that was started with a different SWI-Prolog is restarted instead of reused. Release builds now ship the tested SWI-Prolog for Linux x64, Linux arm64, macOS arm64, and macOS x64 inside the `kibi-swipl-<platform>` packages, and an install that skips optional dependencies still succeeds and explains which package to add.
  - kibi-cli: add `resolveSwipl()` (env, bundled with manifest and SHA-256 verification, PATH), a per-process cache, and `SWI_HOME_DIR` for bundled builds in both `PrologProcess` spawn paths.
  - kibi-cli: engine handshake and requests carry the resolved `<bin>@<version>`; the daemon rejects mismatches and clients replace a mismatched daemon.
  - kibi-cli: `doctor` SWI-Prolog check uses the resolver and loads all required libraries.
  - kibi-runtime: depend on `kibi-swipl`; keep it and the platform packages external in both bundles.
  - kibi-cursor: the worktree resolver accepts `KIBI_SWIPL` or a bundled `kibi-swipl-*` binary in the candidate's installed packages.
  - Release: the publish workflow builds the SWI-Prolog archives in its own run, verifies each SHA-256 sidecar, pinned provenance, and binary checksum, materializes symlinks (npm drops them), packs the four platform packages, and installs the packed tarballs with npm on runners with no SWI-Prolog before publishing; a separate dry-run workflow packs without any publish path.
  - New packages `kibi-swipl` and `kibi-swipl-<platform>` start at 1.0.0 outside this changeset and version together through a changesets fixed group.

- db5376c: Projects can now opt into impact reviews that bind a change to its exact source, knowledge decisions and trusted analysis policy. Kibi validates both staged changes and a complete pull-request diff, rejects stale review evidence, and lets agents prepare an unauthored review template through the CLI or MCP instead of hand-assembling one. Every decision and reviewer field stays for an agent to write; preparation never approves or proves anything.
  - Add versioned impact policy and review schemas, immutable review fingerprints, reviewed Python decorator coordinate migration and the trusted aggregate `check-diff` command.
  - Add the read-only `prepare-impact-review --input` CLI route and `kb_prepare_impact_review` MCP operation; regenerate the bundled operation-access catalog for the agent integrations.
  - Keep the sample CI workflow inactive until it is adopted on a protected target.

- db5376c: Kibi can now analyze source in Python, Go, Rust and a broader set of common programming and configuration languages, offline, while JavaScript and TypeScript keep working as before. Staged checks read source and authored knowledge from one immutable Git tree, inspect both sides of every change, and keep incomplete analysis explicit instead of treating it as proof. Large files now return an explicit analysis failure instead of a second validation error.
  - Add the asynchronous `kibi.symbol-extractor.v2` contract with validated UTF-16 ranges, bounded inputs and host-assigned provenance, plus a ts-morph v2 adapter.
  - Add the optional `kibi-plugin-treesitter` package with pinned WASM grammars, queries, licenses and an approved-analyzer closure verified before import.
  - Capture staged and explicit-diff snapshots from Git objects; merge duplicate symbol-manifest records deterministically and fail conflicting authored fields with `SOURCE_DUPLICATE_CONFLICT`.
  - Add opt-in, bounded parser-phase and Prolog round-trip timing observations that never enter result schemas.

### Patch Changes

- 58083a1: Kibi can use workspaces reached through native filesystem aliases, including macOS temporary paths, without rejecting valid source writes or confusing engine identity. Long temporary paths use a private shorter engine socket path instead of failing to start. GitHub scaffolding preserves the actual README filename on case-insensitive filesystems. Source writes still reject traversal and symlinks that escape the workspace.
  - kibi-cli: canonicalize existing filesystem ancestors before authored-path containment checks and engine identity comparison; reject dangling symlinks.
  - kibi-cli and kibi-runtime: choose an owned deterministic runtime directory whose complete Unix socket path fits the platform byte limit.
  - kibi-cli: select README candidates by actual directory-entry spelling while preserving priority and broken-symlink checks.

- 8622782: An impact review prepared on one machine now still validates in CI, and the MCP server and the CLI agree on whether it is current. Checks only block on incomplete source analysis the author can act on: the committed side of a change never blocks, and a known analyzer limitation such as a Rust macro or a Python decorator matters only where it overlaps the changed lines. Syntax, parse, timeout and integrity problems in the staged file still block. Long-running hosts no longer grow memory with every analyzed file, and Tree-sitter analysis reuses warm workers instead of starting one per file.
  - Identify the impact evaluator by its contract version and the canonical JSON of the schemas it consumes, instead of hashing the installed file tree and `process.version`. Identify the builtin analyzer runtime by its package identity rather than its installed tree.
  - `kibi-runtime` bundles the CLI operations again (`kibi-cli` is a build-time dependency only); it no longer installs `kibi-cli`.
  - Add one shared analysis gate (`analysisObligation`) used by staged checks, impact-review preparation and validation, and impact reports.
  - Classify source paths from a single extension table in `source-classification`, with parity tests against the Tree-sitter catalog and the builtin extractor.
  - Remove analyzed files from the ts-morph project after each v1 and v2 analysis.
  - Add an optional `timeoutMs` budget to `SymbolExtractorV2AnalyzeInput`; the host sets it slightly below its own deadline, so providers report their own timeout. Tree-sitter uses a bounded, persistent worker pool with grammars loaded once per worker, and the host analyzes up to four changed files at a time.

- Updated dependencies [db5376c]
- Updated dependencies [555cf95]
- Updated dependencies [8622782]
- Updated dependencies [db5376c]
  - kibi-plugin-builtin@0.4.0
  - kibi-core@0.14.1

## 2.0.2

### Patch Changes

- d6026da: Kibi's MCP server starts again in OpenCode, Cursor, and Codex. `kibi-mcp@2.1.1` was published against `kibi-runtime@2.0.1`, which predates the result-envelope helpers the server now imports, so the server crashed on load with a missing-export error. `kibi-mcp@2.1.0` is unaffected and can be used until this release is out.
  - Release `kibi-runtime` with `appendPayloadCountField` and `normalizeResultPayload` exported.
  - Raise the `kibi-runtime` dependency floor in `kibi-mcp` (and `kibi-opencode`) to the release that includes them, so an older runtime can no longer satisfy the range.

- f01838e: Search works again on a mature knowledge base, including searches grounded to a changed source file, and it no longer spends a large share of an agent's context on results it has not chosen yet. Search used to ask Prolog for up to 100,000 full entity records regardless of the requested limit, so on this repository even `limit: 5` failed outright with a bounded-output error. Results now come back as summaries by default, which cut a five-hit response from 154 KB to 3 KB while keeping ranking, ordering, and totals identical.
  - Page indexed candidate retrieval in bounded chunks instead of one unbounded read, fixing the `ENOBUFS` failures without changing the candidate set or ranking.
  - Use paged source-file queries for intent searches with source locations instead of falling back to an unbounded full-KB read.
  - Add `fields` to `kb_search`: `summary` (default) returns identifying metadata plus score, reasons, and snippet; `full` returns complete entity bodies as before.
  - Teach the bundled `kibi-usage` skill when to select intent-v1 ranking with grounded facets or source locations, and when a literal lexical query is still the right choice.
  - Fix an unhandled `EPIPE` between tests when an engine socket write lost its peer.

- f01838e: Usage telemetry now records what a call actually returned. Since mid-August every MCP tool result was logged with a count of zero, so a search that returned 190 hits looked identical to one that found nothing, and acceptance reports drew conclusions from fabricated data. Result and violation counts are now read correctly, and a payload that genuinely cannot be parsed is recorded as unknown rather than as an empty result, so a broken logger can no longer look like a healthy but empty knowledge base.
  - Add `normalizeResultPayload` to the result-envelope module and use it in both the MCP and CLI diagnostic loggers, resolving the `{ structuredContent }` wrapper and the bare `kibiProtocol` envelope through one contract.
  - Record `result_count` and `violation_count` as `null` with a `count unavailable` summary when no payload is readable, and omit `zero_results` in that case.
  - Restore `protocol_version`, `result_version`, `result_status`, and `effect_failures` on MCP rows, and fix the mirrored CLI case where a wrapped envelope logged protocol fields but lost the count.
  - Treat unreadable counts as `insufficient_evidence` in the source-lookup acceptance metric instead of silently counting them as non-zero hits.
  - Cover the boundary with an end-to-end test through the real MCP tool registration and logger path; the previous helper-level tests passed throughout the outage.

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

- Updated dependencies [173ed66]
- Updated dependencies [f7c2d56]
- Updated dependencies [e5ab646]
- Updated dependencies [0d161a7]
- Updated dependencies [6513324]
- Updated dependencies [9e17968]
- Updated dependencies [0128b56]
  - kibi-core@0.14.0
  - kibi-plugin-builtin@0.3.0

## 2.0.1

### Patch Changes

- 783cc75: Capability plugins now participate at the real CLI/MCP call sites while default installs keep the same builtin-only behavior.

  Symbol analysis prefers the capability registry when available, ontology matching can compose activated packs for suggest-predicates, and external semantic classifiers run only from `kb_semantic_advisor` and `kb_compile_intent`. `kb_model_requirement` stays a modeling operation and does not call an external classifier. Sync/check/upsert/status/proof paths stay on deterministic builtin analysis. Distribution lists, pack scripts, and docs cover the new plugin packages; Jev remains opt-in.

- 783cc75: Capability plugins can now be loaded safely from a project's package.json without changing default behavior when none are configured.

  Kibi hosts a lazy, injectable capability-plugin registry shared by CLI and MCP. Builtin providers always register; optional packages load only when a capability is first used, with replace/augment/shadow mode rules and an allowlist that keeps external semantic classifiers out of sync/check/upsert/status/proof paths.
  - Add `packages/cli/src/plugins` host loader/registry, composition helpers, and source-analysis service
  - Wire `OperationContext.ensurePlugins` through CLI and MCP runtimes
  - Pass operation context through MCP semantic-advisor / model-requirement / suggest-predicates registration
  - Depend on `kibi-plugin-sdk` `^0.1.0` and re-export the registry from `kibi-runtime`

- 217b044: Provider secrets now resolve the same way in every harness: existing process env wins, then project `.env.kibi` (or `KIBI_ENV_FILE`), then `~/.config/kibi/env`, with legacy `.env` only filling gaps (labeled `legacy_env`). Blank values are unset. `kibi doctor` stays import-free: package/capability/mode/declared for any plugin, plus static first-party Jev secret/model diagnostics from the real bootstrap attribution — never by re-reading files without the pre-bootstrap process snapshot, and never by executing plugin code.
  - Shared `bootstrapKibiEnvironment` with remembered process-key snapshot, blank-as-unset, and `legacy_env`
  - Doctor uses `resolveKibiWorkspaceRoot` + bootstrap `sources`; no `loadPluginPackage` / dynamic import
  - MCP `resolveWorkspaceRoot` delegates to the same canonical resolver
  - Re-export bootstrap helpers from `kibi-runtime`

- 188f875: No user-facing behavior change: `kibi-runtime` now resolves its bundled-skills directory lazily on first use instead of at import time, `isWithinRoot` drops a redundant same-path comparison, `kibi-cursor` drops a provably dead `planDelivered` early return and an always-true stdin branch, and the hook runners' stdin buffering is simplified to an unconditional `Buffer.from`. The reshaping lets the new mutation-testing suite (`docs/mutation-testing.md`, run via `bun run test:mutation`) prove these paths exhaustively — the suite holds a 100% mutation score over `kibi-runtime`, `kibi-codex`, and `kibi-cursor` sources.
- 8985874: Capability plugins now fail closed on unsafe resolution, poisoned loads, and silent classifier errors, and Jev records the model it actually called.

  Project config rejects duplicate package activation and duplicate replace providers. Package entry resolution uses Node/Bun as the source of truth and refuses entries that escape the package root, including via symlinks. A failed plugin import no longer poisons later retries in the same registry. Semantic classifier failures are returned as diagnostics instead of being swallowed, and Jev includes its configured model id in those diagnostics.
  - Validate duplicate plugin activation, secrets, and provider ids
  - Confine resolved plugin entries to the realpath'd package root
  - Evict rejected loadedPackages promises
  - Typed classifier attempt outcomes with diagnostics
  - Configurable Jev model (default `jev-latest`) on errors and requests

- aabd57f: Kibi's runtime package keeps TypeScript symbol analysis portable when installed from a build made elsewhere. It resolves the builtin analyzer through its declared package dependency, so TypeScript resources come from the consumer's install.
  - Externalize `kibi-plugin-builtin` from the runtime bundle and declare it as a runtime dependency.

- db07d8f: Proof diagnostics now agree with the Prolog decision: a structural type-shape unit contract is shown as qualifying, `kibi proof impact` compares against the Git HEAD baseline and exits 0 after a successful report, and mixed-role symbols fail the strict proof integrity gate.
  - Mode-aware candidate evaluation in Prolog; receipt fallback uses `test_receipt_evidence(Context, TestId, Evidence)`.
  - `proof impact` reads `HEAD:proof/baseline.json` with no worktree fallback; diagnostic exit 0.
  - Strict proof workflow and baseline checker include canonical `symbol-traceability`.

- f33a665: Proof failures now name the exact requirement, symbol, and why each `covered_by` candidate did not qualify, without changing what counts as proven. Agents can inspect a requirement with `kibi proof explain` and compare current proof state to the committed `proof/baseline.json` snapshot with `kibi proof impact`, instead of reverse-engineering Prolog or guessing from aggregate counts.
  - Keep `kibi.requirement-proof.v3` and add additive production-symbol `explanations` plus TEST `testResolutions` on the same Proof.
  - Ratchet `proof/baseline.json` to v2 with compact requirement fingerprints; aggregate counts stay the ratchet.
  - Add `kibi proof explain` and `kibi proof impact` as Proof projections, mixed-role leftovers in `symbol-traceability`, and advisory `proof-contract-symbols`.
  - Document the proof-regression workflow in `kibi-usage` 2.1.3.

- Updated dependencies [b375e8f]
- Updated dependencies [e6571b4]
- Updated dependencies [783cc75]
- Updated dependencies [783cc75]
- Updated dependencies [db07d8f]
- Updated dependencies [f33a665]
  - kibi-plugin-builtin@0.2.0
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

### Patch Changes

- b1682f1: Agents receive clearer guidance for repairing the actual supplied mutation request and preserving approved predicate bindings. The scoped additions retain the existing workflow while separating payload recovery from conditional relational modeling.
  - Update `kibi-usage` to 2.1.2 in CLI/runtime sources and the generated Codex/Cursor distributions.
  - Preserve the other three skills and all existing resource content.
  - Retain production-adoption safeguards; development comparisons are not held-out evidence.

- ee0dc49: Plugin hooks, the Cursor MCP launcher, and skill validation now expose the
  same entry paths tests already spawn as processes. In-process coverage can
  exercise stdin, CLI guards, and realpath failures instead of leaving those
  lines invisible to Codecov.
  - Export hook CLI helpers and Agent Plugin / launcher internals for tests.
  - Use a namespace `fs` import in skill validation so realpath errors are testable.

- 5999143: Agent-facing skill docs now use the current status field names, so agents following the freshness and E2E receipt workflows look for fields that actually exist in `kb_status` output instead of stale ones.
  - Bundled `kibi-freshness` and `kibi-usage` skills (all agent mirrors) now reference `proofSnapshotChanges` and `proofSnapshot` (previously `verificationSnapshotChanges`/`verificationSnapshot` from the pre-proof-architecture status schema).
  - The skillopt-eval harness reads `proofSnapshot*` status fields and its held-out eval prompts name the current fields, so "dirty editor path" evidence gathering works against live status output again.

  Dry: completes the `verificationSnapshot*` → `proofSnapshot*` rename from the proof architecture change in the surfaces that earlier commit missed.

- Updated dependencies [d53e77a]
- Updated dependencies [e09882a]
- Updated dependencies [a379c9a]
- Updated dependencies [11ba1ef]
- Updated dependencies [7de82d4]
- Updated dependencies [30dbb06]
- Updated dependencies [c4c3832]
  - kibi-core@0.12.0

## 1.0.1

### Patch Changes

- `kibi-runtime@1.0.0` could not be installed from npm because the publish was
  rejected: the package manifest had no `repository` entry, so npm's provenance
  verification failed with
  "Failed to validate repository information". This release adds the missing
  repository metadata so the package publishes and installs normally, matching
  every other Kibi package.
  - Add the standard `repository` block (`git`, `https://github.com/Looted/kibi.git`)
    to `kibi-runtime/package.json`; no code or behavior changes.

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

### Patch Changes

- e3fd1f2: Clean installations can now build Kibi's shared skill runtime without relying on a dependency supplied by another workspace package. This keeps CI, packed consumers, and direct runtime users consistent with local development.
  - Declare `gray-matter` as a direct runtime dependency because the skill manifest parser imports it.

- 3d7d04f: Generic MCP and CLI agents now discover Kibi's operating rules from bundled skills instead of a long copy-paste prompt. Improving an existing product KB is covered by a `kibi-usage` resource rather than a second manual, so agent guidance stays in one place and cannot drift from the packaged workflow.
  - Add `kibi-usage` `resources/kb-improvement.md` and bump that skill to 2.1.0.
  - Replace `docs/prompts/llm-rules.md` with `docs/generic-agent-onboarding.md`.
  - Remove the obsolete retroactive-init prompt; bootstrap stays in the `kibi-bootstrap` skill.

- 7bc4f61: Symbol coordinates no longer vanish when agents edit symbols, and a stale warm cache can no longer hide the damage. Editing a symbol through Kibi now keeps its exact code location in compiled knowledge, and when compiled state ever loses those coordinates while everything else looks unchanged, the approved coordinate refresh actually repairs it instead of reporting "Imported 0". Refresh failures now stop the operation loudly instead of being logged and ignored, so proof gaps appear immediately rather than after the next full rebuild.
  - Source-first symbol upserts re-extract the canonical manifest + artifact entity before committing; authored `symbols.yaml` stays coordinate-free.
  - Sync cache v2: workspace-root-relative keys, `symbol-coordinates.yaml` fingerprinted with its manifest, explicit refreshes forced through persistence, cache written only after durable save.
  - Generated artifacts become identity-bound v2 records published atomically under a workspace symbol compiler lock; malformed artifacts fail closed everywhere.
  - New MCP/CLI regression suites plus a Prolog proof-stage regression cover persistence, warm-cache repair, and fail-closed behavior.

- Generated symbol coordinates now stay aligned with live source files during sync and source-first mutations, even when operations overlap or fail partway through. Coordinate artifacts are published and restored atomically, so callers do not inherit stale or half-written compiler state.
  - Add workspace-scoped symbol compiler locking and compare-before-restore artifact rollback.
  - Include coordinate artifacts and referenced source files in sync freshness fingerprints.
  - Support explicit `test-suite` granularity for intentionally coarse test anchors.

- 3cb9545: Runtime builds now clean stale bundled skills before copying, so skills removed from source (like the retired `init-kibi` autopilot) no longer linger in `dist/skills/` and leak into packed distributions and the MCP skills list.

  The kibi-runtime build script previously only ran `mkdir -p dist/skills && cp -r src/skills/. dist/skills/`, which never removed directories that had been deleted from `src/skills/`. After the bootstrap-plan onboarding change replaced the `init-kibi` autopilot with the canonical `kibi-bootstrap` skill, every rebuild silently resurrected the removed skill from the previous build output. Consumers listing bundled skills saw a ghost `init-kibi` entry alongside `kibi-bootstrap`, and the MCP skills-adapter contract caught the mismatch. The build now mirrors the CLI package's behavior and runs `rm -rf dist/skills` before repopulating it.
  - build: remove `dist/skills` before copying `src/skills` in `packages/runtime/package.json`

- 8d25c5c: Ship a self-contained engine daemon in the published `kibi-runtime` package so packed consumers can start the Kibi engine.

  The runtime bundle inlines `kibi-cli` operation code whose daemon lookup expects `engine-daemon.js` beside the bundle or under a nested `kibi-cli` install. Published-shaped installs (npm or pnpm isolated mode) have neither, so first-party MCP hosts failed with "The Kibi engine is not built. Run `npm run build:cli`" on first engine use. The runtime build now bundles `packages/cli/src/engine-daemon.ts` into `dist/engine-daemon.js`, giving the existing lookup a working entry point without adding dependencies.

- b97329a: Verification status now remains reusable when the only local changes are operational Kibi artifacts that are excluded from the code snapshot. Those changes still appear in status diagnostics, while source changes continue to mark verification evidence dirty.
  - Derive workspace snapshot dirtiness from snapshot-relevant changes rather than every Git porcelain row.
  - Preserve complete change records and counts for operational diagnostics.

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

- Updated dependencies [1ca62af]
- Updated dependencies [7654339]
- Updated dependencies [400e88c]
  - kibi-core@0.11.0

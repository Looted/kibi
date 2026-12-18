# kibi-cursor

## 2.17.3

### Patch Changes

- 7e68440: **After updating the Kibi Codex plugin, trust its hooks again in Codex.** Codex runs a plugin's hooks only once you trust them, and any plugin update turns them back to untrusted: start Codex interactively and choose "Trust all and continue" at the hooks review prompt. `codex exec` skips untrusted hooks without a message, so a session without the Kibi session brief means the hooks are not trusted yet. The README and install guide now say so. The firm-requirement notice now says what is true on Codex: the edit is already applied when the notice arrives, so the agent checks it against the rule and reverts it or asks you if it breaks it (it used to say to ask before making the edit). The hook commands use `${PLUGIN_ROOT}`, which Codex itself substitutes, and the usage skill is listed in Codex as `kibi-usage` instead of "Kibi Usage".
- Updated dependencies [7e68440]
  - @getkibi/agent-core@0.18.1

## 2.17.2

### Patch Changes

- 066ac02: **Rows show the assumption a rule rests on, not the story around it.** Search cards, `kb_query` rows and the read, search and session hooks now pick the `rests_on` entries that carry a condition or stopgap ("for now", "since nobody uses", "until") before the narrative ones, skip an entry that only repeats the requirement's reason, and never cut one mid-clause: an entry of 220 characters or fewer is shown whole, a longer one is cut at a sentence or clause boundary, and a short budget shows fewer entries whole rather than more cut ones. Before, the first two entries were cut to 160 characters from the front, so a long backstory could push out the line that says the rule holds only for now.

  Technical summary: `chooseAssumptions` and `clipClause` in `agent-core/src/assumption-text.ts` (also home of the stopgap cue words and `stopgapSentences`, which the upsert notes now import) are used by `describeAssumptions` and `formatCardLine`.

  The clause that carries the condition ("nobody", "no one", "only", "for now", "until", "as long as", "assume", "while") is no longer clipped away when an entry is longer than the row's room: the cue clauses are kept whole, other clauses are dropped with an ellipsis only where something was removed, and a row drops `+N more` and shortens its reason before it shortens the condition.

- b0b6f6c: **Refused `kibi branch restore` and `kibi branch migrate` calls are typed rejections.** An invalid branch name, an existing target store, a missing quarantined or legacy store, a store identity that does not match, a `--to` that is not the active branch, an unsupported migration and a missing or wrong approval hash keep their messages and now carry the codes `INVALID_BRANCH_NAME`, `BRANCH_STORE_EXISTS`, `BRANCH_STORE_NOT_FOUND`, `BRANCH_IDENTITY_MISMATCH`, `BRANCH_MIGRATION_UNSUPPORTED` and `BRANCH_MIGRATION_APPROVAL`. Anonymous telemetry counts them as `rejected` answers instead of crashes.
- da43f51: **`kibi check --changed` is faster on large knowledge bases.** The staged symbol rules no longer load every symbol record of the project into their scratch store, only the symbols the change touches (and what they link to), the evidence floor skips copying the store when none of the changed requirements can be in it, and a YAML document that several rules read is parsed once. On Kibi's own knowledge base (about 4,500 symbols, 4-core Linux machine), a check after adding a firm-edit receipt went from 19.2 s to 13.4 s and a check after a code edit from 20–26 s to 17–20 s. Findings are unchanged: the output is byte-identical to before.

  The scratch store for the staged symbol rules starts with every entity that is not a symbol and takes the changed symbols once the check knows them (`symbolProjection`); no rule walks from one symbol to another, and symbols named by another entity's relationship, or by a projected symbol's own, are always included. The first projection into a fresh store no longer retracts relationships that cannot exist. The evidence floor copies the synced store only when `sync-cache.json` names a document for a changed requirement, a pending source exists, the change deletes or renames an entity document, or the cache cannot be read. `loadYamlMemo` memoizes parses of texts over 2 KB by content, bounded to 32 MB of source text, and hands each caller its own copy.

- 44e0874: **Crash reports keep their fingerprint under the @getkibi scope.** Anonymous crash reports from an installed release name the Kibi file and function where the crash happened again, so the same crash groups into one report across the package rename. Frames under `node_modules/@getkibi/<name>/` now report under the same `kibi-<name>` label as source checkouts and the legacy unscoped `node_modules/kibi-<name>/` shims, on POSIX and Windows paths alike. Before this, every crash from an installed `@getkibi` package was reported without a frame or fingerprint.
- 5bb0955: **Reads and edits show the firm requirements of the code that uses them.** When an agent reads a source file, the requirement rows now also name, as `used by <symbol> (<file>)`, the current firm requirements of linked code that imports that file, and before an edit the same requirements come as a `Downstream consumers with firm requirements:` block. Before, only the requirements of the code in view (and of what it calls) were shown, so a rule held by a module that depends on the file, such as a share link that must survive a document being trashed, surfaced only after the edit broke it.

  A read adds at most two downstream rows, after the rows of the code itself and within the same row and character caps. A requirement is shown once per session, whether a read row or an edit named it first. A file imported by more than six linked files is skipped, so a common module does not flood every edit; imports are resolved for JavaScript and TypeScript sources only. The edit note shares the edit snippet's character budget, and OpenCode and Vibe, which have no edit snippet, add it to the held-edit notice of a firm requirement.

  Technical summary: new `downstream-consumers` module with a reverse-import lookup over the KB-linked files; `readContext` takes `downstream` rows and `hookReadRows` finds them for directly read files; `downstreamEditNote`, `claimDownstreamNote`, `withDownstreamNote`, `downstreamEditText` and `snippetBudgetWith` in `snippets`; `editKnowledgeContext` takes `workspaceRoot` and `files`.

  The downstream rows are chosen by relevance: requirements whose title or statement share more words with the symbols being read or edited (and, for an edit, the file's name) come first, then direct importers before module consumers, then consumers that reference a symbol in view, then by id. Large indexes are scanned most relevant first, up to 1,500 consumer files, so a late importer is no longer skipped.

- dd19141: **Downstream requirement rows are shown only when they relate to the code in view.** When a read or an edit names the firm requirements of code that imports the file, a requirement now has to share at least one meaningful word with the symbols in view (and, for an edit, the file name). Before, the free row slots were filled with whatever else the importers implemented, so editing a repository file listed unrelated tag, search and sort rules. When the code in view has no words at all, nothing is filtered.

  Technical summary: `downstreamFirmRequirements` in `agent-core/src/downstream-consumers.ts` drops candidates and importer files whose shared-term score is zero unless the view has no terms.

- 4429e3a: **A requirement that leaves something out of its rule now gets a required step asking for the person's reason.** When `kb_record` or `kb_upsert` writes a statement with a sentence such as "existing bins are left untouched", "except …", "apart from …", "other than …", "excluding …", "does not apply to …" or "leave … as it is", and the requirement's `rests_on` holds nothing the person said about it, the result carries a required `kb_upsert` next action that quotes that sentence and asks for their reason for leaving it out (how many, whose, for how long, who handles it), to be recorded in `rests_on` in their words. A `rests_on` entry counts only when it occurs in the words cited in `origin.ref` and shares at least two meaningful words with the sentence; a fact the agent read in the code does not. A write that sets neither the statement nor `rests_on`, and a requirement the agent chose itself, are not asked. The `kibi-usage` skill now says an exception's reason belongs in `restsOn`.
- 4973d20: **The firm-edit note states the history of the edited lines when its requirement is not in doubt, asks the agent to check with the person first, and `holds` there needs the person's reply to that question.** When the edited code last changed before a firm requirement was recorded and nothing has touched the file since, the note says so.

  After the requirement's statement, the pre-edit note for a firm requirement not in doubt now adds a line: the commit that introduced the current behaviour of the edited symbol's lines (short id, subject and date; the file's commits when the lines are unknown) and the date the requirement was recorded, with the fact that the code has not drifted from the record. The line says the current behaviour predates the record and was made by that commit, and that before any edit that changes it the agent must ask the person, naming the commit and what it does; the request that prompted the edit does not settle it. The line is left out when the file has no history, Git is unavailable, or a later commit changed the file. The general paragraph now says that calling a mismatch "drift" is the person's decision, and that a `keeps` verdict is wrong whenever the code before the edit did not already do what the statement says, even if the edit makes it agree.

  `kb_review_firm_edit` now refuses a `holds` review in that case unless it carries `conflictQuestion`, the exact question put to the person, which must name the commit the note gave (the commit for the edited lines, or the file's last commit when the lines have no history), and `requestQuote` is the person's reply to it: a missing question, a question that does not name the commit, an empty reply, or a reply that is the question or part of it is refused, with a message telling the agent to ask the person, naming the commit and what it does. The request that prompted the edit no longer counts as the person's words there. The question is stored beside the reply in the confirmed contradiction. Where the code changed after the requirement was recorded, or Git has no history for the file, `holds` is unchanged. The tool schema, the `kibi review-firm-edit` input, the history line and the decisions skill name the new field.

  That commit is chosen among the newest twenty that touched the lines: commits that only reformat (the same lines once whitespace, quote style, trailing commas and semicolons are ignored, a reordering, or comments only) are skipped, and the newest remaining one whose changed lines share a term with the requirement's statement is cited, else the newest remaining one, else the last commit. When the last commit that touched the lines is a different one, the line adds `(last touched by <id> "<subject>", formatting or another change)`, and a `holds` question must name one of those two commits.

  `kb_review_firm_edit` looks the edited symbol up in HEAD before it reads that history: the lines of the working tree are not the lines Git follows, so an edit that added or removed lines above or inside the symbol made the check read other code, and it named a different commit from the note. A `holds` question that names the commit the note cited is accepted again; the refusal names only the commits of the symbol's lines, and the file's commits only when the lines have no history.

  That lookup also finds a module-private top-level function, class or `const`/`let` binding in HEAD's text, and failing that uses the span the knowledge index stores for the symbol, so a symbol that is not exported no longer falls back to the file's commits.

  The same lookup runs when the review is sent before any edit, so a module-private function whose file equals HEAD is judged by its own lines too.

- 1dc3c5a: **An `apply_patch` or whole-file write is checked symbol by symbol for firm requirements.** Codex's `apply_patch` and the `write` and `apply_patch` tools of OpenCode (and a `content` write on the other hosts) held or noticed the whole file, so an edit in a function with no rule was told to review the firm rules of the other functions in that file. The hook now reads the changed lines from the patch hunks, or from the difference between the file and the new content, and names only the symbols those lines touch, as it already did for `Edit`. A patch that adds, deletes or moves a file, or whose lines it cannot find, still counts as touching the whole file.

  Technical summary: `editFocus` in `agent-core/src/snippets.ts` takes an optional `base` and derives ranges from `apply_patch` sections (`parsePatchSections`, moved to `path-policy.ts`) and from `content` writes (shared leading and trailing lines trimmed); the Codex, ZCode and OpenCode hooks pass their base directory, and OpenCode computes the focus for every edit tool, not only `edit`.

- ac85dc5: **Read and search hooks name the rules of code the lines in view call.** A handler that calls a function a requirement is linked to now gets that requirement's row too, in the hooks of every host, even though the function is defined in another file.

  The row reads `- REQ-x: title — via assertWithinRefundQuota (quota.ts); why: <first sentence of the reason>`. It is shown once per session, within the same per-event row cap and the session's row cap as the other rows. A requirement linked only to a setting is named too when the code in view reads one of the setting's object keys (six characters or more) as an identifier or through a property chain such as `config.orders.limits.maxRefundsPerDay`; the row then reads `via maxRefundsPerDay (orders.ts)`. Hooks still never search the store by text: only names that equal an indexed symbol of another file count.

  Technical summary: `config-settings.ts` holds the configuration-file predicate and the setting-key reader that `kb_record` and `kb_upsert` share with the hooks; `resolveReadViews` scans the identifiers on the lines in view (the matched lines of a search, the range of a ranged read, or the whole file) and attaches the symbols with current requirements they name as `ReadView.called`; `readContext` adds their rows after the in-view and busy-file rows. Identifiers under four characters, symbols the viewed file defines, and names defined in more than one file are skipped, at most eight symbols are taken per file, and a file with no linked symbol of its own is now a view when it calls one. A search that qualifies too many requirements stays silent, called rows included.

  Called rows use a compact form so that they fit one event beside a long row of code in view: the firmness marker drops the doubt detail (`[firm, in doubt]`; the full text stays on the in-view rows and in `kb_query`), the title is short, and the reason is cut to an even share of what the event has left. A row that still does not fit is skipped and the next one is tried. They are tried setting keys the lines in view read first, then functions those lines call, then whole-file references; inside a group firm first, then the requirement whose title shares more words with the name, then the symbol shared by fewer requirements, then by id.

  A function counts only when the lines in view call it (`name(` or `.name(`), not when they merely mention it, and type shapes, schemas and names ending in `Schema`, `Type`, `Props` or `Dto` never name a row. A configuration object usually implements several unrelated requirements, so a setting key is attached to a requirement only when the two are each other's best match by shared name words (camelCase and snake_case split, plurals made singular, at least two words, ties kept): the key's best requirement, and the requirement's best of all the keys of its configuration object, whether the lines in view read them or not, on every path (ranged read, whole file, search matches). A requirement already shown for the code in view is not repeated as a called row.

- ccefc7c: **A supersede counts as recording a rule.** The hooks on every host now treat an applied `kb_supersede` (a call with `approvedPlanHash`, or `kibi supersede` in a shell) as a knowledge-base write: a session that edits source and then supersedes a requirement is no longer told at Stop that it recorded nothing (on Codex that blocked the turn), and it gets the signoff reminder for the requirement it wrote. A plan-only call and a dry run still count for nothing.

  Technical summary: `effectiveKbOperation` maps an applied `kb_supersede` to `kb_upsert`, `isRequirementUpsert` accepts its payload and the `kibi supersede` shell form, and the `supersede` CLI route is read as a `kb_upsert` like `record`.

- a0b75c3: **A busy file's requirement line keeps its guidance, and person-stated rules win ties.** When a file implements so many requirements that its id line exceeds the row budget, the line now drops trailing ids and shows `(+N more)` instead of cutting the "reading a line range narrows them to the code in view" suffix. In retrieval, a current, firm requirement or decision whose origin is a person wins an exact score tie against an imported or agent-captured one (it never outranks a better match).
- b0b6f6c: **Three more refusals are counted as rejections.** Anonymous telemetry now records `RELATIONSHIP_ENDPOINT_MISSING`, `RELATIONSHIP_SELF_REFERENCE` and `LEVEL_DOES_NOT_CHECK_EVIDENCE` as `rejected` answers, like the other typed refusals, instead of as errors.
- 1dc3c5a: **The operation-access skill states the real MCP tool count.** The bundled `kibi-usage` reference said the MCP catalog has 18 tools; it has 20, and eight under the `core` profile. The skill's numbers and the `core` tool list now come from the tool registry when the skill is generated, so they cannot drift again.

  Technical summary: `scripts/generate-operation-access.ts` reads `MCP_TOOL_ORDER` and `DEFAULT_PROFILE_TOOLS` (now exported from `mcp/src/tools-config.ts`) instead of fixed text; the canonical skill and every mirror are regenerated.

- d53f8ba: **A firm requirement now comes with the other rules on its code path.** `kb_query`, `kb_search` (when its first result is a firm requirement) and `kb_review_firm_edit` list up to five other current requirements linked to the same code path, each with its reason, and ask that one question to the person name every one the change touches. Nothing is added when there are none.

  The code path is the file the firm requirement's symbols are in, plus the symbols its code calls and the settings it reads. The rows are ranked as the read hooks rank theirs, the listing stays within 1,500 characters, and the result carries it as `otherRules` plus an `ask_person` entry in `nextActions`. The session brief, the `kibi-usage` and `kibi-decisions` skills and the Antigravity rules say that a question names every recorded rule the change touches.

  Technical summary: `otherRulesOnCodePath` in `read-context.ts` reuses the whole-file and called-symbol candidates of the read rows; `readEntitySummary` takes `{ doubt: false }` to skip Git reads for the listed rows, and `workspaceKnowledgeIndex` shares the manifest index with `linkedCodeOf`. The envelope lifts `nextActions` of `kb_query` and `kb_review_firm_edit` as it does for `kb_search`.

  A requirement linked only to a setting the code reads counts too: a setting read by the firm requirement's own symbols is listed first (source `setting`), one read elsewhere in the same files comes after the rest. `kibi query <type> --id <id>` prints the same `otherRules` and `nextActions` as `kb_query`: as a JSON object with `entities`, `otherRules` and `nextActions` when there are other rules, a listing after the table otherwise.

- b723cd9: **Editing a plain comment in firm code no longer asks for a review.** In JavaScript and TypeScript, `kibi check --staged` leaves out a plain `// ` prose comment when it decides whether a commit edits code that implements a firm requirement, so renaming a requirement id inside such a comment, or adding, removing or rewording one, needs no receipt. The check lists each file where it did so in a non-blocking `firm_edit_comment_only_skipped` note. A comment is plain only when it is `//` and a space followed by prose with none of `@ # : + ! =` and none of the words `ignore`, `disable`, `enable`, `pragma`, `eslint`, `biome`, `prettier`, `stryker`, `v8`, `c8`, `istanbul`, `vite`, `webpack`, `ts-`, `region`, `fallthrough` and similar tool words. Block and documentation comments, decorators, directive comments (`// @ts-expect-error`, `/* #__PURE__ */`, `// TODO: ...`) and comments above a file's first declaration still count as code. A file that cannot be read reliably (an unclosed string, or JSX) and every other language are compared line by line as before.

  Behaviour changes to know about: a declaration's span now starts at its first decorator or its JSDoc comment instead of at its name, so editing either now counts as editing the declaration, and its stored coordinates move (`kibi sync --refresh-symbol-coordinates` rewrites them). A firm-edit receipt is bound to the code without plain comments, so it survives a later comment edit; a receipt recorded before this release for code that has plain comments asks for one more review.

  Technical summary: the declaration lexer moved from `cli/src/traceability/staged-declaration-change.ts` to `agent-core/src/declaration-text.ts` (`normalizeDeclarationText` is unchanged and re-exported) so the hosts' pre-edit hooks hash code the way the commit gate does. `firmEditCode`, `firmEditFile`, `firmEditOwnCode` and `plainCommentOnlyEdit` in `agent-core/src/firm-edit-review.ts` compute the receipt hash and the comparison, receipts may carry `codeLines` and `stripFrom`, and `cli/src/public/impact/firm-edit-code.ts` is the one place the gate and `kibi review-firm-edit` read code from. `ts-morph-extractor.ts` and `ts-morph-enrichment.ts` start spans with `declarationStart`.

- 224c8d6: **Read rows carry their reason, and called rows count toward the row cap.** Every row a read or search hook shows now ends with `; why: <the sentence of the recorded reason that states its purpose>`, cut on a word boundary at about 120 characters (titles at about 60), so an agent sees why a rule exists and not only that it does. The purpose sentence is the first one that says what the rule is for ("is there to", "so that", "to bound", "to prevent" and the like), so a backstory that opens the reason is skipped, even when it fills the excerpt the summary keeps (the summary now carries the purpose sentence of the whole reason as `why.purpose`); without such a sentence it is the first one. A row without a recorded reason is unchanged.

  Rows for code the lines in view call, or for a setting they read, now count toward the same cap as the rows of the code in view: three rows per event, five for a whole file. They are chosen in this order: firm rows of the focused symbol, settings read on the lines in view, functions called on them, the other rows of the code in view; a whole-file read uses the same order, with every line in view. A called row names its file by base name (`via maxRefundsPerDay (billing.config.ts)`). The event limits rise from 700 to 1,000 characters (1,100 to 1,500 for a whole file) so three rows with reasons fit; the session's 10 rows and 2,300 characters are unchanged. A requirement the lines in view reach through a call or a setting is shown within the event limits even when the session's characters are spent, like a requirement of a symbol in view.

  Technical summary: `rowText` in `read-context.ts` builds the row with `cutWords` and the first sentence of the reason; `appendRows` replaces `appendCalledRows` and takes in-view and called candidates in one ordered list, sharing the event's remaining characters evenly among the rows still to come; `describeEntity` takes an optional title length.

- 066ac02: **A read row keeps its reason.** On the rows of the read and search hooks, each row's why now gets at least 120 characters (or its whole purpose sentence when that is shorter) before any optional part: a long title and the file path give way first, then the lowest-ranked row is left out of the event, so the top row is no longer cut to a fragment while a lower row keeps its full text. A reason is cut at a sentence or clause boundary where it has one. The limits of three rows per event, five for a whole file and 1,000 and 1,500 characters are unchanged.

  Technical summary: `rowText` in `read-context.ts` builds each row from its identity part, the reason's floor, its assumptions and then any extension of the reason, and returns nothing when the floor does not fit what is left of the event.

- bf0c5fd: **A doubt on a read row no longer crowds out the row's reason.** A firm requirement whose code changed after the change it records is still shown as in doubt on the rows of the read and search hooks, but in a short form that names the newest commit and up to three names its changed lines mention: `[firm, in doubt: 947338e9 changed assertWithinRefundQuota, countRefundsSent]`, at most 70 characters. Before, the full note (the commit subject, two changed lines, the instruction to check the code) could fill the event and push the reason off the row. A requirement the code contradicts reads `[firm, contradicted]`. The full note stays on `kb_query`, `kb_search`, `kb_check` and the firm-edit review.

  Technical summary: `describeCodeChangeShort` in `code-drift.ts` builds the short form; `describeEntity` takes a `shortDoubt` flag that the read rows set, and called rows use the same short form.

- 64a64a5: **A `why` or `dropsReason` sent inside `properties` of `kb_upsert` is refused as misplaced.** `kb_upsert` used to report such a reason as missing when it superseded a requirement (the reason was sent, only in the wrong place) and as an unknown property otherwise. The refusal now says that `why` and `dropsReason` belong at the top level of the input, not in `properties`, and shows the same input with the field moved. This check runs before the supersede-reason rule. `kb_record` reads the field from `properties` instead (see its own entry).
- e4e1520: **`kb_record` reads a reason sent inside `properties`.** `why` and `dropsReason` found in `properties` are moved to the top level and listed in `aliasesApplied`, instead of the record being refused as missing its reason. `kb_upsert` still refuses them as misplaced, and the "Corrected input" it shows is now the input as sent, with the field moved in the retry.
- d30e88f: **The `kb_record` line in the session instructions says what `test` takes.** `test` is shown as `TEST-id`, so an agent that never opens the full schema passes a TEST entity id instead of a file path. The gloss comes from the operation schema, and the field description says the same.
- d53f8ba: **Renaming code no longer puts a firm requirement in doubt.** A commit that only renames identifiers in the code that implements a firm requirement, such as a function, a constant or a helper it calls, is no longer shown as a reason to doubt the requirement. Earlier or later commits that do change the code still count.

  A rename counts as only a rename when the commit's changed lines in the implementing code are identical once each old name is written as its new name. A commit that renames and also changes anything else still puts the requirement in doubt.

  Technical summary: `codeChangedAfterRecord` in `code-drift.ts` reads the files the commit touched before and after it and pairs old and new names with `detectNameRenames`, which moved from the CLI's `traceability` folder to `@getkibi/agent-core/declaration-names` so the hooks and the symbol-link rename detection share it. Renames of declarations in other files the commit touches are paired too, so a call to a renamed helper is covered; `renameWords` writes all renames at once.

  A function that calls helpers renamed in the same commit is paired with its own new name as well, so renaming an outer function and the helpers it calls together is still only a rename.

- afe5e80: **A replaced requirement's reason is carried or dropped on the person's words.** `kb_upsert` and `kb_record` now refuse a requirement that supersedes another which records a reason unless the new reason holds the earlier one or `dropsReason` quotes the person's words (also cited in `origin.ref`) that end it; the refusal quotes the earlier reason whole and its retry is the call that carries it. `kb_record` takes `supersedes` and `dropsReason`. `kb_search` and `kb_query` show the earlier reasons beside a requirement that supersedes others, and say "reason not recorded" for one without. A hook that shows a firm requirement with no recorded reason asks the agent to record the person's reason, if they gave one.

  Technical summary: `supersede-reason.ts` (cli) holds the check; `reason-text.ts` (agent-core) holds the carry test, the `earlierReasonsText` rendering and the ask line used by `readContext`, `reasonLine` and `firmEditNotice`; `EntitySummary.earlierReasons`, `SearchAnswerRequirement.earlierReasons` and `notGoverning[].reason` are new fields.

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
- a0d896c: **Agents ask less when a change stays inside what the person said.** The session brief and the `kibi-usage` and `kibi-decisions` skills now treat a request as a question only when it would make a recorded rule false or defeat its why. Work the rule's why allows that goes past what was said or tested, such as a list the person left open or an operation the rule's test does not cover, is a task: the agent does it and corrects the record's wording.

  `kb_record` and `kb_upsert` add a note to `nextActions` and `warnings` when a requirement's statement says "only", "solely", "exclusively", "nothing but", "nothing else" or "no other" and the person's words cited as `origin.ref` (a `human` origin) contain none of them, so the agent writes the statement in the person's scope. The write still succeeds, and an update that leaves the statement unchanged adds no note. The new `closing-words.ts` module holds the check.

- 6dd7f29: **Skills cover conditions, reading search results and replacing firm rules.** The `kibi-usage` and `kibi-decisions` skills and the session brief now cover the steps that went wrong most often in benchmark runs. A condition the person puts on a rule ("for now", "until ...", "since nobody ...") goes in `restsOn` on the same `kb_record`, in their words, and a task that touches the condition of a governing rule's `rests on` raises it before changing code. They say where the rule is in a search result (`data.answer.governing[]`: `id`, `statement`, `why.text`, `restsOn`, `firmness`), to read those fields whole over MCP and CLI JSON, and to search again with the task's own terms, or raise `limit` or pass `offset`, when the result is truncated and no returned rule covers them. Hook rows are the rules of the code in view: a rule governs a request only if its statement covers the behaviour asked for. `kibi-decisions` gives one working recipe with exact payloads for replacing a firm rule (one `kb_upsert` of the new requirement with `origin.ref`, the `supersedes` link and `## Why this changed`, then closing the old one; not `kb_record` first, which writes a firm requirement the next write cannot change) and the error a firm requirement's `kb_upsert` returns without `origin.ref`. At level `remember` the skills ask only for the steps a result's `nextActions` lists and `kb_model` only when listed. They close with `kb_check` with `changed: true`, fix every blocking finding on what the agent wrote (including ones its own write introduced) and re-run until `commitAllowed` is true; `kb_check` with `rules` is a probe, not the closing check. A rule that shows `restsOn` is raised before changing code unless the person's message is the one changing that rule. The session brief, and so the managed section of `AGENTS.md`, gains three short lines for the first three points.
- 1dc3c5a: **The skills describe what the hooks show now.** The `kibi-usage` hook-snippets guide gave "at most 3 rows" in the form `<title> — <symbol>`; it now lists the real limits (3 per event, 5 for a whole file, 10 per session) and every row form and marker the hooks print (`; why:`, `via`, `used by`, `[firm, in doubt: …]`, `[firm, contradicted]`), and says when a requirement is shown again. `kibi-decisions` no longer calls `kb_supersede` "a CLI route": it is an MCP tool and a CLI route.

  Technical summary: canonical skill text under `packages/runtime/src/skills`, mirrors regenerated with `sync-agent-skills.ts`.

- a082b26: **Skills point at the ready-made firm-edit reviews.** The `kibi-decisions` skill now says that the reviews to fill for a `firm_edit_unreviewed` finding are in `evidence.reviewInput` of the `kb_check` or `kibi check --staged --format json` result, so agents no longer pull them out of the suggestion text, and that the result of `kb_review_firm_edit` already includes the changed check on the reviewed files, so no separate check is needed right after it.

  Technical summary: `kibi-decisions` is 1.17.4; the mirrors are regenerated with `bun run sync:agent-skills`.

- b0b6f6c: **An unknown skill or skill resource is a typed rejection.** `kb_skills_load` and `kb_skills_read` with a skill id or resource that does not exist now fail with `SKILL_NOT_FOUND` or `SKILL_RESOURCE_NOT_FOUND` (or `VALIDATION_FAILED` for a path outside the skill), keep the message and the list of declared resources, and are recorded by anonymous telemetry as `rejected` instead of `error`. Other skill failures keep the original error as their cause.
- 1623673: **A staged file that loses its last requirement link is now flagged.** Editing a file such as a `.css` or `.json` while the same change removes its only `implements` link used to pass silently, because the link it had before the change still counted as ownership. Now a file that survives the change is judged by the links the change leaves, so `staged_file_ownership_missing` or `staged_file_impact_review_needed` appears. A deleted file still shows the ownership it had before.

  `analyzeStagedFileCoverage` takes ownership and relationship shards from the effective (post-change) state for every file whose status is not `D`, and from head only for deleted files. The owner-findings candidates in `check` come from the same coverage result, so removed links no longer leak into them.

- 79a94f8: **Telemetry events say whether they come from internal use.** Anonymous telemetry events carry an `internal` flag, so maintainer and benchmark runs can be filtered out of usage figures. Whether events are recorded, the channel and every other field are unchanged.
- e4e1520: **`kb_upsert` and `kb_validate_upsert` accept a link-only write.** `properties` is no longer required, so a write that only adds relationships needs just `type` and `id`.
- Updated dependencies [066ac02]
- Updated dependencies [b0b6f6c]
- Updated dependencies [b2d6e8a]
- Updated dependencies [da43f51]
- Updated dependencies [44e0874]
- Updated dependencies [5bb0955]
- Updated dependencies [dd19141]
- Updated dependencies [4429e3a]
- Updated dependencies [4973d20]
- Updated dependencies [320e868]
- Updated dependencies [1dc3c5a]
- Updated dependencies [ac85dc5]
- Updated dependencies [ccefc7c]
- Updated dependencies [a0b75c3]
- Updated dependencies [b0b6f6c]
- Updated dependencies [d53f8ba]
- Updated dependencies [b723cd9]
- Updated dependencies [914a2a0]
- Updated dependencies [8b629be]
- Updated dependencies [224c8d6]
- Updated dependencies [066ac02]
- Updated dependencies [bf0c5fd]
- Updated dependencies [a9318d0]
- Updated dependencies [d30e88f]
- Updated dependencies [d53f8ba]
- Updated dependencies [afe5e80]
- Updated dependencies [1eed363]
- Updated dependencies [43f41d9]
- Updated dependencies [9a71fdb]
- Updated dependencies [9d3e432]
- Updated dependencies [2c6c1ec]
- Updated dependencies [a0d896c]
- Updated dependencies [6dd7f29]
- Updated dependencies [b0b6f6c]
- Updated dependencies [1623673]
- Updated dependencies [1603b26]
- Updated dependencies [79a94f8]
  - @getkibi/agent-core@0.18.0

## 2.17.1

### Patch Changes

- 01d37e5: The READMEs and developer notes of the Codex, Cursor and OpenCode packages now name the `@getkibi` packages to install, so copying their install lines gives the current packages instead of the unscoped ones.
- 01d37e5: A firm requirement whose code changed since the person last confirmed it now shows that doubt wherever an agent reads it: `kb_query` by id, the governing requirements of a `kb_search` answer, the question a host hook asks before an edit and the permission prompt, not only the commit check. The check for changed code also counts a changed number that the requirement names and splits identifiers on case and underscores, so raising `MAX_RETRIES` from 3 to 5 puts "at most 3 times" in doubt. A `kb_search` page that is empty because of `limit: 0` or an offset past the last result now says so instead of reporting that the search found no match.
- Updated dependencies [01d37e5]
  - @getkibi/agent-core@0.17.1

## 2.17.0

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

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- e108b93: A firm requirement is now put in doubt only by a commit whose changed code lines (not comments) share a term with its statement, so a change to one field of a shared symbol no longer casts doubt on the requirements about its other fields, and repositories without Conventional Commits no longer see every commit count. The doubt names the changed lines. When a firm requirement under review is in doubt, the firm-edit review on every host and the Vibe pre-edit hold now lead with the doubt and say that the verdict is `contradicted`, not `keeps`, when the code before the edit already says otherwise, even if the edit agrees with the record. A `kb_upsert` that writes a pair review against a requirement in doubt now says so and asks the writer to show the person the doubt before they approve the verdict. The Vibe prompt hook no longer searches the KB for each prompt, as no other host does; it keeps the rule note, and requirements reach the agent next to the code.

  Technical summary: `code-drift` reads each candidate commit's patch (`git log -L` with the patch, or `-p --unified=0`), keeps added and removed code lines that are not comment-only, and counts the commit only when a line shares a term (`termsOf`) with the requirement's statement; `CodeChange.lines` carries the first changed lines. `firmStatementLines` and `firmEditBeforeReason` lead with a requirement in doubt. `pairReviewDoubtWarnings` adds the `pair-review-partner-in-doubt` note to `kb_upsert`. `kibi-prompt-context.mjs` emits only the rule note.

- 664c28b: A firm requirement whose code changed in Git after the change it records is now shown in doubt wherever Kibi shows it: in `kb_search`, in the requirement rows the hooks add when code is read or edited, and in the firm-edit review. Kibi names the newest such commit and any changeset it touched, so an agent checks the code before citing an outdated decision as support. A person's `holds` verdict, recorded after that commit, clears it. In Mistral Vibe, Kibi now holds the first edit of a firm requirement's code before it lands, as the other hosts ask before such an edit. The Vibe prompt hook also shows the in-doubt reason on its search hits.

  Technical summary: `kibi-agent-core` adds `code-drift` (`codeChangedAfterRecord`, `describeCodeChange`), `linkedCodeOf` in the knowledge index and `EntitySummary.codeChanged`. A requirement is anchored on the pull request or commit its origin cites, else on the commit that added it. Commits whose Conventional Commits type is chore, style, refactor, ci, build, docs or test are ignored, and the symbol's line range is followed with `git log -L` when its coordinates are known. `describeEntity`, the firm-edit statement lines and `kb_search` cards and notes show the doubt. `kibi-vibe` adds the `kibi-firm-edit` `pre_tool` hook (`firmEditBeforeReason`): it denies the edit with the requirement, its statement and the review input until a `keeps` receipt recorded after the denial covers the same edit, and it is off with `KIBI_CONFIRM_FIRM_EDITS=0`. The host plugins' hook bundles are rebuilt.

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
- Updated dependencies [41583d4]
  - @getkibi/agent-core@0.17.0

## 2.16.1

### Patch Changes

- Windows x64 bundled SWI-Prolog now publishes under `@getkibi/swipl-win32-x64` so npm's unscoped name filter no longer blocks the release. Existing installs pick up the scoped optional dependency automatically when updating `kibi-swipl`.
  - Renamed `kibi-swipl-win32-x64` to `@getkibi/swipl-win32-x64` in the `kibi-swipl` resolver, `optionalDependencies`, package catalog, and release manifest.
  - Updated `kibi-runtime` build externals and `kibi-cursor`'s worktree resolver to recognize `@getkibi/swipl-*`.

## 2.16.0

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

- 6b4bb5d: The `kibi-usage` proof guide says that a `calls` claim excludes only the members it names: "never call `exec.Command`" still proves for code that uses `exec.CommandContext`, `&exec.Cmd{...}` or `exec.LookPath`. For a rule like "never run a process", list every member that does it, or use a prefix such as `os/exec.*`.
- 287c9fd: The Cursor worktree MCP resolver now recognizes the bundled Windows x64 SWI-Prolog (`kibi-swipl-win32-x64`, which ships `lib/swipl/bin/swipl.exe`) as an available runtime, so a worktree whose only SWI-Prolog is that bundle is no longer rejected as missing one.
- 708d968: Hook notes on every host waste fewer turns on rules that are already recorded.
  - A prompt sentence that only restates a current requirement (every topic word, number and negation already in its title or one sentence of its statement) no longer triggers the rule note or the stop-time capture reminder. A new number, term or negation still reads as a rule.
  - The capture reminder and the rule template say that `kb_record` returns every remaining step and approval at once, and that the approvals go to the person in one question.
  - A busy file's snippet names the requirements it cannot show in full ("Also linked (N more): ...") before it drops them on the tightest budget.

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

- 4f85076: The Claude Code, Codex, Cursor and ZCode pre-tool hooks no longer replace a `workspaceRoot` that the agent passes on a Kibi MCP call. Before, a call that named another git worktree was silently answered from the session's checkout, so a read returned the wrong branch and a write would have landed in the session's knowledge base. The hooks now add the session's workspace only to a call that carries none, which is what the kibi-usage skill tells agents to do for a worktree.

  `stampKibiWorkspace` returns undefined when the tool input already carries a non-blank string `workspaceRoot`; a blank or non-string value is still replaced. The four host hook runners return their silent result for a Kibi MCP call that names its own workspace instead of an `updatedInput` rewrite, and their committed hook bundles are regenerated. REQ-agent-hosts-kb-call-workspace-stamp records the rule with a positive and a failure-side scenario, verified by the new TEST-agent-hosts-kb-call-workspace-stamp, which runs the stamping tests of the helper and of the four host runners.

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

- 17bb194: Every operation result now keeps its data within 24,000 characters, on MCP and on the CLI JSON route alike. On a large KB, `kb_coverage` returned 5 MB by default and 21 MB with `limit: 500`, which hosts with a tool-result cap refuse.
  - One shared fitter cuts list results (`kb_query`, `kb_search`, `kb_find_gaps`, `kb_graph`, `kb_sparql_remote`) to the rows that fit, always at least one. A cut result carries `truncated`, `truncation` (`returned`, `total`, `omitted`, `nextOffset`), a `RESULT_TRUNCATED` info diagnostic and a next action that repeats the call with the next `offset`. A single row past the budget is cut and names the parts it left out in `omittedFields`.
  - `kb_coverage`, and `kb_query` without an `id`, return summary rows unless the call passes `fields: "full"`. `kb_coverage` returns `repairPlanSummary`, `symbolRepairPlanSummary` and `migrationPlanSummary` unless `fields: "full"`, reports `matched` (the rows its filters select), and fits its own result to the budget.
  - A repeated `kb_coverage` call on an unchanged store reuses the computed report instead of recomputing it for every page.
  - A `kb_check` with `rules` lists its findings in pages (new `offset` input) instead of in full. The `symbolDebt` file list fits into what the budget leaves and counts the rest in `filesOmitted`.
  - `kb_graph` takes `offset` and reports `nodeCount`; `maxNodes` and `maxEdges` are capped at 2,000 and 5,000.
  - A list or report read whose data is still over 64,000 characters is refused with `RESULT_TOO_LARGE`. Outputs with no smaller form, such as `kb_status`, are returned whole.
  - `kb_job_status` returns a finished job's data once instead of with its text.
  - The `kibi coverage`, `report`, `signoff`, `migrate` and `query` commands still print the whole report.

- 79f5a84: An abstained or weak `kb_search` answer now says what to do next in its structured result, not only in the text. When the first page of a search abstains or matches weakly, `nextActions` holds a `kb_query` that lists the requirement titles (of the `type` filter when one is given), with the reason that a weak or abstained search is not evidence that nothing is recorded and that the titles show the words to search with. Weak and abstained searches also carry a `notes` field with the corresponding guidance. A file path written in the question adds a `kb_search` next action that repeats the question with that path as `sourceLocations`, and a question about contradictions adds a `kb_check` next action with the `domain-contradictions` rule; both mirror advice the text already gave.
- 4cddea5: `kb_search` and `kibi search` now answer a question with decisions: five one-line cards for the requirements and ADRs that match it best, and up to seven more decisions related by meaning.
  - Each card is one line of at most 300 characters. The words of the question are ranked over each decision's title, statement, facts and implementing symbols, and decisions scoped to the files you pass rank first. Near-identical decisions share one card, which lists the ones folded into it (`fields: "full"`).
  - When the search-hints plugin is installed, its meaning ranking is fused into every search instead of being asked only for weak answers, and the decisions it finds that are not already a card are listed beside the cards. A decision is credited with the meaning of the scenarios, tests and facts it links. Without the plugin, or when it fails, the words rank alone.
  - A requirement is named as governing only when its card covers at least half of the question. When no card does, the answer is weak: it names no governing requirement, lists the question's words that no decision holds, and never says that nothing governs.
  - Passing `type` (`fact`, `scenario`, `test`, `symbol`) searches those entities as before, ten rows by default.
  - `kibi.search-hints.v1` providers are now asked to score every decision and the entities it links, up to 50,000 entities per call (`SEARCH_HINTS_MAX_LIMIT`), instead of returning at most 20 hints.

- a4019b7: Search hints are now on by default. `kibi-plugin-search-hints` ships with `kibi-cli` and `kibi-runtime` (and so with the MCP server and every agent integration). On every default `kb_search`, its meaning scores are fused into the decision-card ranking and up to seven additional related decisions appear in `queryAnalysis.hints.items`, with no setup. A project that names its own `kibi.search-hints.v1` provider in `kibi.plugins` keeps it, in any mode, and `kb_search` with `hints: false` still skips hints for one call.

  The bundled model package adds about 33 MB to an install. Its model is English-only. To turn the default off, for example because the knowledge base is not written in English, the environment does not allow a bundled model, or another provider is configured instead, list the package in `package.json`:

  ```json
  { "kibi": { "declinedPlugins": ["kibi-plugin-search-hints"] } }
  ```

  The provider stamp of the bundled plugin reads `external: false`, which tells it from a provider the project configured. Bootstrap no longer offers the plugin, and the bootstrap and usage skills say it is on and how to turn it off.

- Updated dependencies [71f0537]
- Updated dependencies [708d968]
- Updated dependencies [8cb077c]
- Updated dependencies [4f85076]
- Updated dependencies [da54a73]
- Updated dependencies [c1fe951]
- Updated dependencies [1743450]
- Updated dependencies [df6dbfd]
- Updated dependencies [0851175]
- Updated dependencies [4cddea5]
  - kibi-agent-core@0.16.0

## 2.15.0

### Minor Changes

- 4e808b8: An edit of code that implements a current firm requirement now needs the agent's recorded verdict before it can be committed, on every host and without one. `kibi check --staged` blocks a staged change inside such a symbol (`firm_edit_unreviewed`) until each edited symbol has a current `keeps` receipt, written by the new `kibi review-firm-edit` command to `.kb/firm-edit-reviews/<REQ-id>/<file>--<symbol>.json`. A receipt is bound to the requirement's statement and the symbol's code when it is recorded, so it stops matching when either changes. A `changes` verdict keeps the change blocked (`firm_edit_breaks_rule`) until the requirement is superseded with the person's words. The finding prints the exact input to pipe to the command, and `kb_check`'s impact diagnostics report the same findings during the work.

  Receipts are the agent's judgment, never the person's approval: `kibi signoff` lists each one under its requirement as judged by the agent, not approved by you. The Claude Code PreToolUse hook no longer asks about an edit whose symbols all have a current `keeps` receipt, and when nobody can answer its question it tells the agent how to record one and retry. The Codex, Cursor and ZCode pre-edit notices name the command. `KIBI_CONFIRM_FIRM_EDITS=0` still turns off only the hook question, never the staged gate. The command is CLI-only, so the MCP tool list does not grow.

- 95c1d4b: Loading the `kibi-usage` skill now costs about 4.8k characters instead of 55k. Its body is the arc an agent follows on every change: choose the interface, search for prior intent, edit, record the decision, check and commit. Second-agent edits, the predicate decision tree, requirement size, domain subjects, reading a hook snippet, quantified claims, entity bodies and firmness, and typed results moved to resources the body names, so an agent reads them with `kb_skills` (`action: "read"`) only when a task needs them. The skills no longer teach a dry run before and a read-back after every write: one `kb_upsert` reports what it wrote, and `dryRun: true` stays as an optional preview. `kibi-commit-review` now says not to edit `.kb` files by hand and that staging `.kb` with the change is expected, instead of forbidding any opening of a file under `.kb`.

  Technical summary: kibi-usage 3.0.0 keeps a 3.4k-character body and adds `resources/interfaces.md`, `hook-snippets.md`, `recording.md`, `results-and-recovery.md`, `second-agent-edits.md`, `domain-subjects.md`, `quantified-claims.md`, `predicate-ontology.md` and `requirement-size.md`; two paragraphs written for single evaluation cases were removed. kibi-commit-review 1.7.0, kibi-decisions 1.14.0, kibi-freshness 2.4.0 and kibi-traceability 2.6.0 drop the default dry-run and read-back steps. Host mirrors, canonical hashes and the CLI's bundled copy are regenerated. The SkillOpt `safe_typed_mutation` signal "symbol readback after write" becomes "symbol queried before write", and the optimizer prompts no longer ask candidates to add a read-back.

- 5c0f71b: Agents are no longer told that a request sets a rule just because it describes today's behavior. A prompt such as "API keys currently never expire; add a 90-day expiry" used to trigger the "this request reads as a rule" note on "never". Now "never" and "always" count only as an instruction ("Never log keys", "make sure we always ..."), questions and code are ignored, and "must", "from now on" and the other deontic phrases count as before. The session-start text, the `kibi init` agent instructions and the kibi-usage and kibi-decisions skills now also say what a conflict is: a request that would make a recorded requirement false, including narrowing it or adding an exception. Touching the same code is not a conflict, and an agent that cannot tell asks.

  `statedRule` (kibi-agent-core) splits the prompt into sentences with fenced and inline code removed, skips questions other than requests ("Can you make sure ...?"), and matches `never`/`always` only at the start of a clause or after "make sure"/"ensure". The Claude session-start context is reworded to stay within its 1,200-character budget. kibi-usage 2.49.0, kibi-decisions 1.11.0. Run `kibi init` to refresh the managed Kibi section of `AGENTS.md`.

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

- 9e09a88: A requirement written through the CLI (`kibi record`, or `kibi upsert` of a requirement) now raises the end-of-session signoff reminder on every host, as one written through `kb_record` or `kb_upsert` already did.
- ff0e920: The commit gate and the agent hooks now share one test for a retired requirement. `kibi check --staged` used to skip a `closed` firm requirement while the hooks still asked before an edit of its code; a closed requirement is done and still governs, so the gate now asks for a `kibi review-firm-edit` receipt as well. A closed requirement that a current requirement supersedes guards nothing: the hooks no longer ask about it, `kibi check --staged` no longer gates its code, and `kibi review-firm-edit` names its successor instead of recording a receipt. The hooks now also treat `archived` and `removed` as retired, as the impact review already did.
- f1aee9a: The Cursor stop hook no longer sends a follow-up in a workspace that never adopted Kibi (no `.kb/manifest.json`); before, one edit in a plain repository produced a "recorded nothing in the knowledge base" message.
- b23a13a: Docs and skill text now match the smaller default tool list and the shared session brief. They no longer say that every session lists all 16 MCP tools, and each host plugin's README describes what its session start now adds.
  - The `operation-access` resource of `kibi-usage`, the CLI reference, Connect an agent, the OpenCode Code Mode note and the `kibi-mcp` README say that a session lists six tools unless the `full` profile is chosen, and that the rest run through the CLI with the same input.
  - The Claude Code, Codex, Cursor and ZCode READMEs describe the shared session brief their session start adds.
  - `kibi-commit-review`'s staged-gate resource points at the `kibi-usage` Record step. It used to point at the Safe workflow section, which the core-arc split removed.
  - The landing page FAQ says `kb_check` reports how many rules it evaluated, now that the rule list appears only when a default rule did not run.

- da9818c: The firm-edit commit gate now sees every change to code that implements a firm rule: constants and arrow functions, lines only removed from a function, and a function removed together with its symbol record. A note or link added to the rule's document no longer switches the gate off; only a new statement, a new status or a superseding requirement does. A keeps receipt now counts in the pre-edit hooks only for the retry of the edit the same session asked about, so a receipt committed earlier never skips the question in a later session.
  - `kibi check --staged` (and the staged analyzer behind `kb_check`) gates any symbol with an `implements` link to a current firm requirement, whatever its role; attributes `-U0` hunks that only remove lines to the declaration they sit in; and reports a removed symbol record that implemented a firm requirement as `<symbol> in <file> (removed, …)` until a keeps receipt for the removal is staged.
  - The requirement counts as restated only when its statement or status differs from the base commit, or when a requirement the commit adds or edits supersedes it.
  - `kibi review-firm-edit` accepts `"staged": true` to review the code and requirement in the Git index; the gate puts it in the printed input when the file has unstaged edits. It also accepts coarse `.kb/symbols.yaml` symbols with source coordinates (the ones the hooks ask about) and symbols the change removed.
  - Receipt files are named `<symbol>--<hash>.json`, the hash covering the source file and symbol, so long paths no longer fail with `ENAMETOOLONG` and `a b.ts` and `a_b.ts` no longer share a file. Receipts under the earlier `<file>--<symbol>.json` names are still read, and a new review replaces them.
  - The hooks and the CLI read a requirement's statement with one shared reader (multi-paragraph `semantic_text` included), and the hooks find the reviewed code wherever it moved in the file, so a valid receipt no longer reads as stale.
  - Claude Code honours a keeps receipt only when it was recorded after that session asked about the edit; Codex, Cursor and ZCode notify once per requirement per session regardless of receipts.
  - The change-scoped declaration comparison keeps string and regex literals verbatim (so `//` inside a regex is no comment and whitespace inside a string counts), keeps a space where two tokens would join, and only drops blank lines and trailing whitespace for languages without C-style comments, such as Python.

- 0fef7b0: The pre-edit firm-requirement question no longer depends on `.kb/symbol-coordinates.yaml` being present and current. That file is a local cache, missing in a fresh clone and stale once a file changes after the last sync, and without it an edit of firm code got no question or notice on any host. A symbol whose coordinates are missing, run past the end of the file, or no longer name it near its first line now counts as touched by any edit of its file, as do file-level records, so the hooks ask (Claude Code) or tell the agent to ask (Codex, Cursor, ZCode, OpenCode).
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

- 34a1be8: A `kb_check` scoped to `sourceFiles` no longer fails when it cuts a result with more violations than diagnostics to its size budget; a violation without a diagnostic now costs only its own text. In a workspace nested inside a larger Git repository, the scoped check now recognizes the agent's own `.kb/` document changes (Git reports them relative to the repository root), so their findings are listed instead of counted as omitted.

  Small simplifications in `kb_upsert`'s inventory fill-in, `kb_apply_plan`'s legacy migration ordering, the migration plan, check policies, pending-source receipts and `statedRule` change no behavior; new tests pin each of those decisions.

- 2725748: `kibi proof run-steps` now reads proof steps from the `proof/steps` directory by default, with one `<test_id>.json` file per proof-bearing test holding `{test_id, steps}`, and falls back to `proof/steps.json` when that directory does not exist. Adding a test's steps no longer edits a file every other branch also appends to, so parallel branches stop conflicting on it. A steps file whose `test_id` differs from its file name is refused. A project with both `proof/steps/` and `proof/steps.json` is refused with a message naming both, so a half-finished move never runs only some tests. Only regular `*.json` files whose name does not start with a dot are step files (a macOS `._*` file or a folder is skipped), and a directory with no step files says so. The optional argument (now `[steps-source]`) accepts either a directory or a JSON array file. Existing projects keep working unchanged; to move one, write each entry of `proof/steps.json` to `proof/steps/<test_id>.json` and delete the old file.
- 9e09a88: The edit hooks locate an edit sent with `replace_all` (`replaceAll`) at every place it changes, not only its first match, so a firm symbol touched only by a later match is asked about and shown.
- 0f2ab5b: Agent hooks: rules written as list items or with emphasis (`- Never log API keys`, `**Never** ...`), or after phrases such as "also", "let's", "remember to", "need to" and "may never", read as rules again. Descriptions ("tokens currently never expire, and always have been stored"), "never mind", "never-ending" and "always a pleasure" no longer do, and `~~~` fences, indented code blocks, `>` quoted text and questions asking to be told something are skipped.

  The rule capture template now carries the `## Context` and `## Source` sections kb_check asks of a new requirement and says a scenario and test come next. Claude Code no longer counts a `kb_upsert` dry run as a recorded decision. Cursor delivers the capture template with the first source edit of a rule session instead of the second. Sessions without a session id no longer share one set of markers forever: a new session starts afresh (on Claude Code, unless it resumes or compacts the last one), a session without an id that has been idle for two hours ends at the next prompt, and markers of sessions untouched for a week are removed at session start.

- 3ee32d8: Agents now get a concrete way to record a rule the person stated, instead of a reminder that is easy to answer with "there was none".
  - When a prompt reads as a rule ("must", "never", "from now on", ...) and the session then edits a source file, the hook gives the agent once per session a `kb_upsert` template for that requirement: title, firm, the person's words as origin, the rule as one sentence, and the changed file and function as `implementedBy`. No template is sent once the session has written with `kb_upsert`.
  - The Stop reminder quotes the detected rule phrase and asks the agent to record the rule behind it before reporting the work done, or to say in the final report why the phrase is not a rule. Without a rule phrase the reminder is unchanged.
  - Claude Code gives the template as context after the edit (after a shell edit only when no other note is due), Codex and ZCode after the edit, and Cursor before it. The `kibi-decisions` skill describes both messages.

  The template's `implementedBy` field needs a `kb_upsert` that accepts it.

- 3ff13d0: The prompt-time rule note no longer misses rules about errors or rules stated next to a bug report. A line counts as pasted tool output only in the shape tools print (`TypeError: ...`, `Error: ...`, `java.lang.IllegalStateException: ...`, `WARNING [x] ...`, `at fn (file.ts:3:7)`), so "Error messages must never include the stack trace", "ValidationError must always carry the field name" and "At login (and signup) users must accept the terms" are read as rules again. A bug report's frame applies only to its own clause ("Fix the bug where guests can post; from now on only admins are allowed" states a rule), "I must approve each release" is a rule while "I have to leave soon" is not, and a single-quoted clause that states a rule ("Our policy is 'API keys must never be logged'") is kept.
- f9e92c5: Each governing requirement in the `kb_search` answer now carries `why`, its recorded reason, so a question about why a rule is what it is can be answered from the record in one call.
  - `why` is `{ recorded: true, text, from }` or `{ recorded: false }`. The reason comes from the requirement's `rationale` field, then its "Why this changed" section, then a Why, Rationale or Context section, then a linked current ADR's decision; a section that says "Reason not stated" records none. `text` is at most 280 characters.
  - When the answer must shrink to its byte budget, the reason text goes after ADR excerpts and side lists, before the requirement's own facts and links.
  - The answer note and the `kibi-usage` skill say to quote the recorded reason, not a neighbouring requirement's, and to say none is recorded when `why.recorded` is false.

- be9cc7c: No behaviour change for users of the Claude Code, Codex, ZCode or Cursor plugins: their hooks now share one copy of the workspace opt-in check and the hook input reader instead of keeping their own.
  - `kibi-agent-core` adds two entry points. `kibi-agent-core/workspace-optin` resolves the Kibi workspace for a session directory and says whether it is opted in. `kibi-agent-core/hook-input` reads the hook payload from stdin and parses the Codex and ZCode payload fields.
  - The Claude Code, Codex and ZCode hooks resolve the workspace through `kibi-agent-core/workspace-optin`. Their standalone MCP launchers keep their own copy, because they run without installed dependencies.
  - The Codex and ZCode hooks parse their input through `kibi-agent-core/hook-input` and recognize Kibi MCP calls through `kibi-agent-core/kb-mcp-tools` directly, without a local wrapper. The Claude Code and Cursor hooks keep their own input parsers and read stdin through the shared reader.

- bc2df1d: The edit hooks recognize more shell edits of a file: a `cd` inside a quoted `bash -c` script, subshells and `{ ...; }` groups, `if`/`then` and loop bodies, the `time`, `timeout <duration>`, `xargs` and `!` prefixes, and the `>|`, `&>` and `&>>` redirections.
- 0d48b7f: A shell call that writes firm code in place (`sed -i`, `perl -i`, `>`, `tee`) now gets the firm-requirement notice before it runs on Codex, Cursor, ZCode and OpenCode, as an edit of those files does, read as a whole-file write. Only Claude Code asked before.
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

- 1d99b47: kb_upsert now says when a requirement it writes records no reason. Creating a human- or agent-authored requirement, changing its statement, or changing a fact value it is grounded on, while it has no rationale, no Why, Rationale or Context section and no linked ADR, adds a note asking for the person's own words and saying not to write a reason of one's own. When a fact value changes under a requirement that does record a reason, the note quotes that reason and asks whether it still holds. The `rationale` field description now says to send it in the same write whenever the person gave a reason.
- 98c748b: The `Why:` line of the hooks' edit note now names the requirement its reason belongs to (`Why: ... (REQ-x rationale)`, or `Why: no reason is recorded for REQ-x.`). The line used to follow the whole list of requirements, so it read as the last one's reason. A recorded reason of "Reason not stated", which `why` writes when the person gave none, is no longer shown as a reason with an author and date; the note says no reason is recorded, as `kb_search` already did. When a file's code implements both a requirement and the closed requirement it supersedes, the note lists the current one first and marks the other `(closed, superseded by REQ-y)`.
- Updated dependencies [42d3197]
- Updated dependencies [7db492d]
- Updated dependencies [9e09a88]
- Updated dependencies [ff0e920]
- Updated dependencies [da9818c]
- Updated dependencies [4e808b8]
- Updated dependencies [8386b5c]
- Updated dependencies [0fef7b0]
- Updated dependencies [d5b01c4]
- Updated dependencies [c180e2d]
- Updated dependencies [ccda902]
- Updated dependencies [34a1be8]
- Updated dependencies [9e09a88]
- Updated dependencies [0f2ab5b]
- Updated dependencies [5c0f71b]
- Updated dependencies [3ff13d0]
- Updated dependencies [be9cc7c]
- Updated dependencies [192e238]
- Updated dependencies [bc2df1d]
- Updated dependencies [2be11a1]
- Updated dependencies [bf3c060]
- Updated dependencies [98c748b]
  - kibi-agent-core@0.15.0

## 2.14.0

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

- 37de7f9: Usage telemetry now records a skill loaded through `kibi skills load`, `kibi skills-load`, `kibi skill` with `action: "load"` or MCP `kb_skills`, so later operations in that workspace report `skill_loaded_before`. Before this, only host hooks marked a load. The mark belongs to the workspace root that answered the call: the CLI resolves it from the directory it runs in, and the MCP server uses the workspace it serves (a call routed to another workspace is recorded by that workspace's server), so a server started in a home directory no longer marks every repository below it. A mark counts only for its own workspace root, not for directories below it. Only the workspace path's hash is stored.

  `kibi-usage`: a payload rejected twice with a typed error is not resent; the agent fixes the rule and field the error names, or follows `nextActions`. The relationship direction table adds `requires_predicate`, `requires_rule`, `assumes`, `depends_on` and `exempts`, and explains `relationship_source_mismatch`.

- 9d5aac1: `kibi-usage` 2.48.0: the split recipe now records a `pair_reviews` entry for each pair of children that share a subject, with the claims of both and `origin.kind: agent`, and says that a verdict on requirements that are neither `must` nor firm needs no approval. The size guidance says review findings are listed in `kb_check`'s `qualityDiagnostics`, not in `violations`, so zero violations does not mean a finding is cleared.
- Updated dependencies [37de7f9]
  - kibi-agent-core@0.14.0

## 2.13.2

### Patch Changes

- 3cce94f: Removing the inline `implements` comments that Kibi stopped reading no longer stalls an agent. An edit that only deletes such comments, whole lines or a comment trailing code, is not treated as a change to a firm requirement, so the editor hooks do not ask a person to confirm it, and `kibi migrate` now prints the comment review with its instruction in the migration section instead of counting it in the quality backlog. This covers replacement edits, whole-file writes and `apply_patch` edits in Claude Code, Codex, Cursor and ZCode. Technically: `removesOnlyDeadImplementsComments` in the shared decision guard compares the edit's old and new text line by line, accepting a line whose code is unchanged and whose trailing comment was cut, and for an `apply_patch` envelope accepts only an `Update File` section for the edited file whose removed lines are all such comments and that adds none (never an added, deleted or moved file, and never a patch it cannot parse); any other change in the same edit keeps the confirmation.
- Updated dependencies [3cce94f]
  - kibi-agent-core@0.13.1

## 2.13.1

### Patch Changes

- 3e0e613: Search and the edit hooks no longer treat a closed requirement as if it were current. A closed requirement may be done and still hold, so it stays findable, but it now ranks below a current requirement that matches as well, and a closed requirement that a current one supersedes is no longer offered as a candidate for a file no symbol links.
  - `kb_search` scores a closed requirement that no current requirement supersedes at 0.75 of its match and gives the reason `demoted: closed`. The answer applies the same factor to a closed requirement reached through a matched fact, scenario or test, so it follows a current requirement reached as well in `governing`. A superseded requirement keeps its 0.5 demotion.
  - The answer proposes the replacement of a superseded requirement only when that requirement scored at least 0.8 of the best candidate's score, so a weak match on an old requirement no longer pulls its replacement into an unrelated answer. The old requirement still names its replacement under `notGoverning`.
  - The edit hook note (every host) and an impact `kb_check` for an unlinked file list current candidate requirements before closed ones and leave out a closed requirement that a current requirement supersedes, read from front matter links and relationship shards. kibi-agent-core exports `replacedRequirements` for this.

- 773e5ca: The Cursor hook runner exports `hasKibiConfig`, the check that a workspace root holds `.kb/manifest.json`. Hook behavior is unchanged.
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

- 30d56b9: The file-context hint that hooks inject now points agents at `kb_query({id, includeBody:true})`, which returns the requirement's full body including why it exists. The hint previously suggested `kb_query({id})`, which returns the statement without the body.
- 3c6809e: The `kibi-usage` skill now explains reading another repository's knowledge base: the read tools take `kb` to answer from a pinned KB dependency, a dependency is never written, and re-pinning with `kibi deps lock` is asked about first.
- c6d1600: A `Kibi-Impact: none` line never changed the result of `kibi check --staged`, so it is no longer parsed or documented, and the `kibi_impact_override_missing_rationale` diagnostic is removed. A behavior edit is cleared only by staged evidence or by a `.kb/symbols.yaml` that covers every declaration of the file. An entity document that quotes the declaration now counts as staged evidence instead of being dropped.

  Behaviour change: the diagnostic id `kibi_impact_override_missing_rationale` no longer exists. The bundled `kibi-commit-review` skill drops the audited no-impact section.

- 2b7ede7: A requirement whose behavior no longer exists can now say so: set `status: retired` with a `retired_reason`. Until now `closed` meant both "done and still valid" and "retired", so a retired requirement without a successor kept being served as governing by search, hooks and every current-intent check. A retired requirement stops governing, and `kibi check` makes sure nothing current is left hanging off it. This is KB schema 14: run `kibi migrate --yes`, then review the requirements it suggests retiring.
  - New requirement status `retired`, with the required field `retired_reason`. `kb_upsert` refuses `status: retired` without a reason. A retired requirement is out of proof scope ("requirement is retired"), listed under `notGoverning` by `kb_search`, and treated as retired by `symbol-owner-superseded` and the context check.
  - New blocking check rule `retired-reason-missing`: a retired requirement must state why.
  - New blocking check rule `retired-owner-only`: a current fact, scenario or test whose every owning requirement is retired must be relinked to the current owner, archived (`status: deprecated` for facts and scenarios) or deleted (tests).
  - `kibi migrate` (KB schema 14) lists every `closed` requirement that nothing supersedes and whose own source says it was retired (its proof exemption, title, body or a `historical-status:` tag) as a `req_retired_status_suggest` review action. Approving one by id sets `status: retired` and a `retired_reason` quoting those words. Kibi never retires a requirement on its own.
  - `kibi migrate` now suggests `retired` instead of `closed` for requirements with the legacy statuses `deprecated` and `rejected`, and `kb_upsert` lists `retired` instead of `deprecated` as a requirement status.
  - The `kibi-usage` skill explains when to retire a requirement instead of closing it.

- Updated dependencies [3e0e613]
- Updated dependencies [30d56b9]
- Updated dependencies [df02251]
- Updated dependencies [6411b83]
  - kibi-agent-core@0.13.0

## 2.13.0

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

- 0e2b5b9: A dry-run `kb_upsert` through MCP no longer counts as a recorded decision. Validating an upsert used to silence the end-of-turn reminder that the session changed source files and recorded nothing in the knowledge base.
- 029f99b: Telemetry now shows where agents struggle, using fixed signals only. A refused payload names the rule it broke (a JSON Schema keyword or a Kibi check such as `inventory_missing`) and the Kibi schema field (an unknown field name is sent as `other`); an upsert reports whether it was a dry run, a bucketed relationship count and its attempt on the same entity; a search reports a bucketed result count, whether it abstained or showed hints, and whether it repeated a search from the last two minutes; events say whether a Kibi skill was loaded in the workspace in the last 30 minutes, which every host's hooks now detect; and a Kibi fault carries its top stack frame inside Kibi's own packages with a fingerprint, never a path, line or message. Retries, repeated searches and skill loads are matched from one-way hashes kept next to the local queue. A kb_validate_upsert or dry-run refusal also returns `rejection` with its code and issues. The Claude Code plugin's PreToolUse hook now also runs for the Skill tool.
- Updated dependencies [ad02757]
- Updated dependencies [9684b7c]
- Updated dependencies [dd11641]
- Updated dependencies [029f99b]
- Updated dependencies [03d2308]
  - kibi-agent-core@0.12.0

## 2.12.0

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

- f718e79: Remove unreachable branches found while covering the multi-language proof code with unit tests. Behavior is unchanged:
  - The type-position check of the TypeScript references reader stops at the enclosing statement without a trailing fallback.
  - Source classification reads the two ambiguous extensions (`.pl`, `.h`) without a third, impossible case.
  - A symbol refresh failure no longer has a message for a coarse symbol, which is anchored to its whole file and never reported.
  - The tree-sitter reference reader's first-error search and its `System.Environment` check drop branches no input can reach.
  - `kibi-agent-core` exports `moduleFileFromUrl`, which telemetry uses to find its own module file when a bundle drops `import.meta.url`; the Claude Code, Codex and Cursor hook bundles are rebuilt with it.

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

- Updated dependencies [f718e79]
  - kibi-agent-core@0.11.2

## 2.11.0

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

- Each hook decision is now recorded in usage telemetry, as on the other hosts (`KIBI_TELEMETRY=0` turns it off). The README npm copy route replaces an earlier copy instead of nesting into it and explains that the copy needs no `node_modules`, and the missing-`kibi-mcp` error says how to use a global `kibi-mcp` through the manual MCP entry.

- The kibi-usage skill (2.40.1) describes the `must keep true` line of edit snippets as the requirement's modeled claims or its own statement.

- Edit snippets say what the lead requirement must keep true as the claims its facts model, in words with their operator and members (for example "REQ-GREET must keep true: The greet function must not call console.log."), or as the requirement's own statement, instead of listing internal fact IDs and subject keys. A requirement title that an older Kibi cut at a dot inside a name is shown whole.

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
- Updated dependencies [f9ec786]
  - kibi-agent-core@0.11.1

## 2.10.1

### Patch Changes

- ce41f02: Agents now keep a signoff in the pull request it approves. The guidance used to time the signoff as an end-of-work step and said only that an agent must never set `approved_by` itself, so agents often opened the pull request first and then carried the person's answer in a separate follow-up pull request.
  - kibi-usage 2.37.0, kibi-decisions 1.5.0 and kibi-commit-review 1.4.0 (and the signoff-views resource) say to ask for the signoff before opening or merging the pull request, and to record the person's answer (their name in `approved_by` or a `*_waiver_approved_by` field, their words in `origin.ref` or `approval_ref`) on the same branch and pull request. Writing down an answer the person gave is not self-approval. A pull request that only carries a signoff, firmness or waiver approval is ruled out.
  - The stop-hook signoff reminder (Claude Code, Codex, Cursor, ZCode) adds the same rule. So do the `agent-requirement-unapproved` check action, the `dimension_unrepresented` repair hint and the waiver lines of `kibi proof explain`.

- 43d4366: Usage telemetry data is cleaner and more complete. Telemetry is now off when the home directory lies inside the temp directory, as eval, packaging and end-to-end harnesses set it, so each harness run no longer counts as a new install; Kibi's own eval and packed-test sandboxes also set `KIBI_TELEMETRY=0`. Events now name the host agent from `CLAUDECODE`, `CURSOR_AGENT`, `CODEX_SANDBOX`, `GEMINI_CLI`, `OPENCODE`, `AI_AGENT` or the MCP client name, carry a hashed host session id in every host, and say whether they come from a hosted cloud workspace. Failed CLI commands and MCP tool results now carry a fixed error category: the result's error code (for example `upsert_dry_run_invalid`), the failing `kibi doctor` checks, or the `kibi migrate` approval problem. `kibi migrate --apply-safe` now prints the current plan hash when the approved hash is missing or out of date.

  Hooks in Claude Code, Codex, Cursor, ZCode and OpenCode now all send the anonymous `kibi_hook` event (before, only Claude Code did, and only in diagnostic mode for the others), and each hook remembers, as hashes in `telemetry-sessions.json`, which host session last ran in the workspace. CLI and MCP events take the session id from `KIBI_SESSION_ID`, `CLAUDE_CODE_SESSION_ID` or `CODEX_THREAD_ID` when the host exposes one, and otherwise from that workspace marker (at most 30 minutes old), so events from Cursor and OpenCode sessions, which expose no session variable, can be grouped too. Every host's hook also sends the queue when it is due, and right away at the end of a turn.

- Updated dependencies [ce41f02]
- Updated dependencies [43d4366]
  - kibi-agent-core@0.11.0

## 2.10.0

### Minor Changes

- 01c1dbd: The kibi-usage skill (2.36.0) now teaches agents to model the dimension of a quantified claim instead of its verdict. A claim that says every, each, all, at most, exactly, a role, a status or a count is grounded on an integer count or bound, a set or a typed rule over a variable, not on `= true`, so Kibi has something that can vary. The skill tells agents to act on the advisor's unrepresented quantifier or numeric cue, and to try an integer count with `kb_model` (`mode: "requirement"`) before settling for an ontology gap.

  Requirements are now specified by scenarios that carry their inputs. Each scenario sets `expects` and assumes its own `property_value` fact on the grounding's subject and property: a success scenario with an allowed value, at least one rejection or error scenario with a forbidden value, and zero, one and many cases for quantified claims. The skill states that an assumed forbidden value is linked only from the scenario and does not contradict the requirement.

  SkillOpt gains two quantified-claim cases in the rule-lane-modeling family, scored on a non-boolean grounding and on rejection and success scenarios that assume their inputs.

## 2.9.8

### Patch Changes

- a4f7f6b: Exhaustive proofs can now cover a catalog: `domain_source` takes a `field` key, and when the export is a list of records Kibi reads that field of each record as the domain member (an operation catalog's `name`, for example), in TypeScript, JavaScript and Python. A record without the field fails the read, and `field` is accepted only for `kind: exhaustive`.

  Regex and string proofs can now read one field of an object: a dotted `pattern_source.export` such as `BRAND.name` walks the export's fields (object keys, dict keys or class attributes) and names the missing field when one is absent. A proof file that imports `BRAND` counts as importing `BRAND.name`, for exhaustive domains as well.

- 8aea1b0: Source proofs can now prove the order of a list. A set fact with property `precedes` and operator `includes` lists pairs spelled `"A -> B"`; it holds when Kibi's read of the source has both A and B and every A comes before every B, and a failed check names the items that are out of order or missing. JSON and YAML sources take a new `field` key with `select: items`, which reads one key of each list item in document order (for example the `run` command of each workflow step).

  An arithmetic `value_source` export can be dotted (`POLICY.eventLimit`) to read one field of an object export, in TypeScript, JavaScript and Python.

  The kibi-usage skill (2.33.0) documents `field`, `precedes` and dotted exports.

- f3150b5: `kb_search` can now suggest which requirements a weakly answered question probably means, found by meaning instead of shared words. Install the optional `kibi-plugin-search-hints` and activate `kibi.search-hints.v1` in `replace` mode under `package.json` `kibi.plugins`. When the intent answer abstains or its top score is below 0.44, `queryAnalysis.hints` lists up to ten current requirements (a hit on a scenario, test or fact is shown as its requirement, under `via`) and the text names the first five. Hints never change the ranked results, the answer layer or abstention, and `hints: false` turns them off. On Kibi's own KB, 20 reworded questions found the right requirement 2 times in the top three; with hints it is shown 14 times.
  - New package `kibi-plugin-search-hints` bundles the MIT-licensed potion-base-8M static embedding (about 7.7 MB, int8) with a pure JavaScript tokenizer checked against the upstream one. It needs no network, native code or download, and caches entity vectors in Kibi's runtime directory, rebuilding only entities whose text changed. It is optional and not part of the default install.
  - `kibi-plugin-sdk` adds the `kibi.search-hints.v1` capability and `validateSearchHintsResult`: a provider may name only the entities it was given, at most 20, scored between 0 and 1 in score then id order. `augment` mode is rejected for it.
  - A provider that throws, times out, returns an invalid result or cannot load gives no hints and a diagnostic; the search still answers.
  - `kb_plan_bootstrap` offers `kibi-plugin-search-hints` once the KB holds 50 or more requirement documents. Plugin offers now carry the `mode` to activate them in. The `kibi-usage` and `kibi-bootstrap` skills cover hints and the offer.

  Migration: none required. Without the plugin, `kb_search` answers exactly as before.

- Updated dependencies [d89c1d2]
  - kibi-agent-core@0.10.0

## 2.9.7

### Patch Changes

- a84493d: Symbol coordinates no longer cause merge conflicts. `.kb/symbol-coordinates.yaml` is now a local cache that every `kibi sync` derives from source; it is gitignored and never committed. Before, each coordinate record carried a hash of its whole source file, so any two branches that edited the same source file conflicted on it, even when they touched different declarations.

  What changes for you:
  - `kibi init` adds `.kb/symbol-coordinates.yaml` to `.gitignore`. Every `kibi sync` refreshes the cache incrementally, re-extracting only symbols whose source or identity changed, and never rewrites `.kb/symbols.yaml`.
  - The staged check judges symbol evidence by the declaration titles in the staged `.kb/symbols.yaml`. When those titles cover every declaration of a staged source file, that is impact evidence for it, so a body-only edit to a modeled symbol now commits with only the `symbol_semantic_review_needed` warning instead of needing a coordinate refresh staged with it. A renamed or added declaration that `.kb/symbols.yaml` does not list still fails, and the message names the uncovered and stale titles.
  - `kibi check-generated --staged` checks only the `.kb/symbols.yaml` layout and rejects a commit that stages the coordinate cache.
  - Schema 13: `kibi migrate` adds the gitignore entry and removes a committed `.kb/symbol-coordinates.yaml` from the Git index while keeping the local file. Commit the result once; until then `check-generated` blocks commits in repositories that still track the file.
  - The reviewed refresh gate for Python decorator coordinates is retired, since there is no committed coordinate refresh left to review.

## 2.9.6

### Patch Changes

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

## 2.9.5

### Patch Changes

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

## 2.9.4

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

## 2.9.3

### Patch Changes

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

## 2.9.2

### Patch Changes

- 45036a3: Signoff guidance no longer tells agents to attach `latest.html` as a file. Chat apps (the Claude apps, Slack and most others) show an attached HTML file as raw source or a download, so agents now share the page only as a rendered page, such as a Claude Artifact, and otherwise leave the message text as the whole view. Updates the kibi-decisions and kibi-commit-review skills (1.2.1), the `kibi signoff` page note and the stop-hook reminder.
- Updated dependencies [45036a3]
  - kibi-agent-core@0.9.1

## 2.9.1

### Patch Changes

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

## 2.9.0

### Minor Changes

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

### Patch Changes

- 7a3edce: Signoff is now one readable view instead of loose chat text. `kibi signoff` lists the requirements a change adds, rewrites, retires or affects, each quoted with its firmness, origin, scenarios and proof state, and `kibi signoff --questions` numbers the decisions waiting for you next to the recorded rule each one would change or conflict with. The output is a fenced Markdown block for the agent's reply, a self-contained HTML page (`--format html --open`) or JSON, and every run keeps the latest view in `.kb/briefs/signoff/`.

  Claude Code renders the block as Markdown through a new `MessageDisplay` hook (`KIBI_SIGNOFF_DISPLAY=0` turns it off), OpenCode 2 draws it as a framed card with a `/kibi-signoff` command and a toast, and VS Code offers a **Kibi: Show Requirements Signoff** panel that refreshes as the agent updates it. The `kibi-decisions` and `kibi-commit-review` skills now tell agents when to run it.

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
- Updated dependencies [180196c]
  - kibi-agent-core@0.9.0

## 2.8.2

### Patch Changes

- 10c158c: Bootstrap plans now name what to compare for intent claims they cannot model, not only for the claims they plan. A claim left as "Intent claim needs authoring" next to a prose-only current requirement on the same topic gets a `conflict-review:` diagnostic naming that requirement, with an instruction to compare the two when the claim is compiled with `kb_compile_intent` and to report the verdict through `conflictReviews`; the knowledge-source summary and `recommendedActions` count those claims. The pre-commit hook (`kibi check --staged`) now blocks an entity document the commit adds or edits without the body context that full `kibi check` requires (`entity-context-missing`), so a commit can no longer carry an entity `kb_upsert` warned about.

  Migration: commits that add or edit a requirement, scenario, test, ADR or observation fact without body context are now refused by the hook. Entities that already lacked context at the last commit, and entities the schema 8 migration acknowledged in `.kb/manifest.json`, are not blocked, so migration commits and edits to legacy entities keep passing; add a `## Context` section (requirements) or a prose body to new entities.

  A `kb_upsert` refused for a coarse symbol link now returns a coded error (`SYMBOL_GRANULARITY_VIOLATION`) in the MCP error envelope and the CLI JSON route, with the same message; before, only a dry run carried a code. The candidates in that message, and in the hook's `symbol_granularity_violation`, list functions, methods and accessors before properties. `kb_status` `schemaStatus.warning` on a legacy KB without a manifest now says to run `kibi migrate --yes`, matching `bootstrap.nextAction` and `kibi doctor`.

## 2.8.1

### Patch Changes

- 5552b1f: `kb_compile_intent` no longer reports "no conflict" for intent it could not check. Prolog compares only requirements that have a logical model, so a claim the advisor left as an ontology gap, or one next to a current requirement that exists only as prose, used to come back as `no_conflict` even when discovery had just returned a requirement saying the opposite. The plan now says the check is unresolved, names the related requirements the agent must compare, and blocks when the agent reports a conflict. Bootstrap plans name the same requirements for review before approval.
  - `contradictionAnalysis` gains `reasons` (`unmodeled_target` with the claim keys, `unmodeled_related` with the requirement ids, `analysis_unavailable`), `reviewCandidates` (up to five related current requirements with discovery score at least 0.1: id, title, the sentence sharing the most terms with the intent, statement, score, `modeled`, `review`) and `nextAction`. Any reason makes `outcome` `unresolved`.
  - New `kb_compile_intent` input `conflictReviews: [{requirementId, verdict: "conflict" | "no_conflict", note?}]`. A `conflict` verdict makes the outcome `conflict` and the plan `blocked`; `no_conflict` clears that candidate. A verdict on a current requirement discovery did not rank is honored; one that names no current requirement is ignored with a diagnostic.
  - Pending reviews do not change the plan status: a plan whose propositions are modeled stays `ready` with `Contradiction check incomplete: …` in its diagnostics and becomes `no_conflict` once every candidate is reviewed. An unmodeled target keeps the plan `needs_resolution` as before, and its outcome stays `unresolved` after review.
  - `kb_plan_bootstrap` adds `review_against:<id>` evidence and a `conflict-review:` diagnostic for each planned intent claim that has prose-only current requirements on the same topic.
  - `kibi-usage` 2.20.0 and `kibi-bootstrap` 3.15.0 tell the agent to compare and report instead of reading `unresolved` as consistent.

- Updated dependencies [f4c5822]
  - kibi-agent-core@0.8.1

## 2.8.0

### Minor Changes

- 00d2871: The Codex, Cursor and ZCode hooks now act on recorded decisions while the work happens, as the Claude Code hooks do.
  - **Firm requirements before the edit.** When an edit changes code that implements a current firm requirement, the pre-edit hook tells the agent to ask the person before an edit that breaks that rule, naming the rule; once per requirement per session. These hosts cannot put the question to the person from a hook (Codex has no "ask", Cursor does not enforce one, and the ZCode adapter stays advisory), so this is a notice to the agent. Set `KIBI_CONFIRM_FIRM_EDITS=0` to turn it off.
  - **Stated rules are captured.** A prompt that reads as a rule ("must", "never", "from now on") gets the note that recording it with `kb_upsert` is part of the change: through a new `UserPromptSubmit` hook in Codex and ZCode, and in Cursor through a new `beforeSubmitPrompt` hook whose note arrives with the next pre-edit message. When a session changed source files and wrote nothing with `kb_upsert`, the stop hook asks once for the decision to be recorded (Codex continues the turn with it; Cursor adds it to the stop follow-up; ZCode adds it to the Stop context).
  - **Codex unlinked-file candidates** are ranked by the latest prompt's words as well as the path's.

  `kibi-agent-core`: new `kibi-agent-core/decision-guard` entry with the host-neutral pieces (`firmRequirementsTouched`, `firmEditNotice`, `confirmFirmEdits`, the prompt and stop notes, and per-session markers). `kibi-claude` now imports its firm-edit and capture texts from it; behavior is unchanged.

### Patch Changes

- Updated dependencies [00d2871]
  - kibi-agent-core@0.8.0

## 2.7.6

### Patch Changes

- Updated dependencies [b9ec91d]
  - kibi-agent-core@0.7.0

## 2.7.5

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

- Updated dependencies [d960810]
  - kibi-agent-core@0.6.0

## 2.7.4

### Patch Changes

- a26ba8c: A firm requirement or ADR can no longer be reworded in place by an agent. `kb_upsert` refuses to change its title, statement or ADR body, or to lower its firmness, unless the write cites new words from the person who owns the rule, and `kb_check` reports the same change made directly to the file. Context sections, tags, status and links stay editable, and superseding with a new firm decision still works as before.
  - `kb_upsert` (dryRun and `kb_apply_plan` steps included) rejects an in-place claim change of a current firm decision without a new `origin.ref` (or `approval_ref` on a requirement): `Entity validation failed: <ID> is a firm decision, so kb_upsert does not change its <fields> in place`.
  - New canonical `kb_check` rule `decision-firm-edited` compares current firm decisions with `HEAD` and blocks a changed claim that cites no new human words; it reports nothing outside a Git checkout or before the first commit.
  - A requirement's claim is its title, its `semantic_text` (or the statement its body derives); an ADR's claim is its title and body. Lowering firmness or replacing the origin with an agent's counts as a change.
  - `kibi-usage` skill 2.18.0 tells agents not to edit firm decisions in place; the `firmness` input schema description now states the origin-derived default and the edit rule.

## 2.7.3

### Patch Changes

- cd4723e: Rules a person wrote or imported are no longer treated as an agent's own default choice when they carry no `firmness`. A requirement or ADR without `firmness` now reads as `firm` unless an agent wrote it, so an agent asks before replacing it, and bootstrap records the rules it imports from your documents as firm with a reference to the passage. The usage skill now treats any request that conflicts with a recorded rule as a question: the agent names the rule and asks, whatever the rule's firmness, and changes it only when the person says so. Run `kibi migrate --yes` to move a KB to schema 10; existing supersedes are acknowledged and no source file is rewritten.
  - `effectiveFirmness` takes the entity's origin: an absent value is `default` for `origin.kind: agent` and `firm` otherwise (human, import, migration or no origin). `kb_query` rows and `kb_search` answers show the derived value.
  - Hook snippets label a current firm decision `[firm: ask before changing]` (was `[firm]`) and no longer label retired decisions. The Claude Code and ZCode session-start context adds one sentence: a request that conflicts with a recorded requirement or ADR is a question, so the agent names the rule and asks before changing the code or the rule.
  - `decision-firm-superseded` applies to origin-derived firm targets; `decision-firm-unreferenced` still applies only to an explicit `firmness: firm`.
  - KB schema 10: the `firmness-from-origin-v10` step and the automatic `firm_supersede_acknowledge` plan action record pre-existing supersedes of such decisions in `.kb/manifest.json` `firmSupersedeAcknowledged` (`FROM -> TO`); only listed edges are exempt, and never an explicitly firm target.
  - Bootstrap intent-claim and normative-markdown requirement steps write `origin: {kind: import, ref}` and `firmness: firm`.
  - Skills: `kibi-usage` 2.17.0 (conflicting request means ask; firmness from origin; write firmness explicitly), `kibi-bootstrap` 3.13.0 (imported rules are firm imports, including hand-authored follow-ups).

- Updated dependencies [cd4723e]
  - kibi-agent-core@0.5.0

## 2.7.2

### Patch Changes

- 526a585: The bundled `kibi-usage` skill (2.16.2) tells an agent that a `kb_search` answer may list only part of a requirement's facts (`moreFacts` names how many more and the `kb_query` that lists them), that `kb_model` mode `predicates` without a `requirementId` answers what a proposed rule would conflict with, writing nothing, and that `kb_query` with `includeBody: true` shows a requirement's authored prose.

  Technical summary: the `skills/` mirrors in these packages are regenerated from the runtime skill canon; no code changes.

## 2.7.1

### Patch Changes

- The bundled `kibi-usage` skill (2.16.1) now tells an agent that changes a grounded requirement's text to analyze the new prose with the requirement's `id` first, so the `Claim-key drift against the stored ledger` warning fires before any write, and it explains the two-sided proposition-complete error. Before, the Codex and Cursor packages would have kept shipping the 2.16.0 skill text after the CLI and MCP server already carried the new behavior.

  Technical summary: the `skills/` mirrors in these packages are regenerated from the runtime skill canon; no code changes.

## 2.7.0

### Minor Changes

- 5ad4319: Requirements and ADRs can now say how firmly they were decided, so a later agent knows whether it may change a decision on evidence or must ask a human first. Mark a rule a person stated `firmness: firm` (it must cite their words in `origin.ref`, or `approval_ref` on a requirement), a guess `firmness: exploratory`, and leave the rest unset (`default`). `kibi check` now blocks a firm decision without that reference (Kibi checks that it is present, not that it is genuine), a decision that is not firm superseding a firm one, and a current requirement or ADR that supersedes another without a `## Why this changed` section naming the evidence. `kb_search` and `kb_query` show the firmness of each decision; the editor hooks label firm and exploratory ones.

  Migration: this is a hard rollout with KB schema 9. Run `kibi migrate --yes` once; it records every supersede edge that predates the rule in the manifest (`supersedesReasonAcknowledged`, as `FROM -> TO`), so those do not block, and an advisory `supersedes-reason-acknowledged` diagnostic counts them. No source file is rewritten and no reason is invented. New supersedes must explain themselves, including a new one on an acknowledged decision.

  Technical summary: new optional `firmness` property (`firm` | `default` | `exploratory`) on `req` and `adr` in the JSON schema, the `kb_upsert` input schema, the markdown extractor and the Prolog entity schema; the schema rejects it on other types. `kb_upsert` judges firmness as it will be written: an update that omits `firmness` keeps the stored value (also in the compiled store), and a write that leaves a decision firm without a reference is rejected. `decision-firm-superseded` checks every superseder, retired ones included, so a chain cannot launder a firm decision; shard edges from deleted entities are ignored. New rules `decision-firm-unreferenced`, `decision-firm-superseded` and `supersedes-reason-missing` (canonical, blocking) and `supersedes-reason-acknowledged` (info) read authored requirements, ADRs, front-matter `supersedes` links and relationship shards, so they agree before a sync. `LATEST_KB_SCHEMA_VERSION` is 9; the `decision-firmness-v9` migration step and the `supersedes-reason-acknowledge` fragment action write only `.kb/manifest.json`. Search answer rows and `kb_query` results carry the effective firmness of requirements and ADRs; hook snippets append `[firm]` or `[exploratory]`. The `kibi-usage` skill gains a "Decision firmness" section.

### Patch Changes

- adac6d1: `kb_delete` (and `kibi delete`) now treats a returned deletion plan as a result instead of an error. Deleting an entity authored in a Markdown or YAML file returns `outcome: "plan_returned"`, an empty `errors` list and a `nextActions` entry whose `input` is the exact `kb_apply_plan` call (`{plan, approvedPlanHash}`) to run unchanged; an authored requirement returns `outcome: "supersession_required"` with a `kb_upsert` supersession template. The `approvedPlanHash` input now works: repeating the delete with the plan's hash applies the freshly computed plan in one call, and a stale or different hash fails with `DELETE_PLAN_HASH_MISMATCH` without writing. A new `dryRun: true` input previews relationship and direct entity deletes (counts, source writes with hashes, skipped effects) without touching sources or the store.

  Technical summary: `executeDelete` builds `nextActions` for the authored plan path, lists only real per-id failures in `errors` (plus any resolved non-authored id the plan does not cover), and on a matching `approvedPlanHash` delegates to `executeApplyPlan` under the lock it already holds, which gained an optional `onCommitted` callback so a post-commit failure is still classified as committed. Relationship deletes gain a dry-run branch after preflight that renders shard and authored-source patches without writing, using the new `planRelationshipShardRemovals` (which `removeRelationshipsFromShards` now wraps). The `kibi.kb_delete.v1` result adds optional `outcome`, `dryRun`, `wouldDelete`, `planHash`, `sourcePaths` and `recoveryJournalId`; the input schema adds `dryRun` and documents `approvedPlanHash`. MCP contract fixtures, the MCP, CLI and error references, and the bundled kibi-usage and kibi-traceability skills (with their host mirrors) are updated.

- Updated dependencies [5ad4319]
  - kibi-agent-core@0.4.0

## 2.6.11

### Patch Changes

- b1d003a: Agents working under the Kibi host hooks now have a guide to the snippet that arrives before a read or edit: which line names the governing requirements, which lists the facts the edit must keep true, which tests prove the file, what the one-line follow-up and the unowned-file and unreadable-manifest notes mean, and which `kb_check` call to run afterwards. The modeling cheatsheet also explains where a `claim_key` comes from and how to repair a mismatch instead of editing the clause text.

  Technical summary: kibi-usage 2.15.2 gains a "Reading a hook snippet" section describing the lines `kibi-agent-core/snippets` renders (`Kibi knowledge for …`, `must keep true`, `Decision`, `Covered by`, `Next layer`, the `kb_check` line, `focusUpdate`, `unownedSourceNote`, `unreadableManifestNote`); host skill mirrors are regenerated. `docs/modeling-cheatsheet.md` gains a "Claim keys" section covering derivation from `claim_text`, the `kb_model` sources of the key, the mismatch error and the grounding-target rule.

- 8f3f586: Permission grants written the way product owners write them now model as permission rules. `kb_model` (mode predicates) accepted "may", "can", "is allowed to" and "are permitted to" but rejected "must be able to", "are able to", "have permission to" and "are entitled to" with "required semantic cue absent", so a requirement such as "An admin must be able to read any analysis request" ended as an ontology gap even with complete argument bindings. The semantic advisor now also treats "have permission to" and "are entitled to" as normative clauses, and inferred permission bindings drop the leading article and singularise the resource, so "any analysis request" and "analysis requests" bind the same actor, action and resource key that the allow/deny contradiction check compares.
  - `predicate-applicability.ts`: the permission_rule cue and the normative-intent gate accept `must/shall/should be able to`, `is/are able to`, `is/are entitled to` and `has/have permission to`, including the common-verb form right after the grant.
  - `clauses.ts`: `has/have (no) permission to` and `is/are (not) entitled to` are normative assertions; bare `is/are able to` stays descriptive so stored inventories keep their roles.
  - `predicate-inference-1.ts`: grant and prohibition forms of the new cues bind actor, action, resource and decision; actors and resources lose their determiner and resources are singular.
  - The builtin semantic classifier's permission signal recognises `permitted`, `able to`, `entitled to` and `permission to`.
  - kibi-usage 2.15.1: the deny example shows the singular resource and lists the grant wordings `permission_rule` accepts.

## 2.6.10

### Patch Changes

- e00adf2: Projects set up with kibi-cli before 2.18.0 keep every symbol on one flow-sequence line of `.kb/symbols.yaml`, and the host hooks read none of it: the Claude Code hooks told agents that no symbol in a linked file was tied to a requirement, on every edit, when the opposite was true. The shared hook scanner now reads flow-layout manifests like block ones, the Claude Code edit hook no longer calls a file unowned when the manifest is unreadable or when the coordinate artifact binds a symbol to it that the scanner could not read (it says once per session that the manifest could not be read instead), and a plain `kibi sync` rewrites such a manifest in block layout once, keeping comments and order.

  Technical summary: `kibi-agent-core` `knowledge-index` gains a flow-collection reader for `symbols: [ … ]` sections (single or multi-line, CRLF safe) and for flow values inside block records, the index reports `manifest` (`missing` | `empty` | `indexed` | `unreadable`), `coordinateFiles` and `unlinkedFiles`, and the cache format moves to v2 so stale indexes rebuild. `kibi-claude` adds `unreadableManifestNote` (once per session) in place of `unownedSourceNote` for an unreadable manifest or a coordinate-bound file with no indexed record; the Claude and Codex hook bundles are rebuilt. `kibi sync` calls `normalizeManifestLayout` on every tracked symbol manifest ahead of its no-op fast path, through the same `blockifySymbolManifest` helper `kb_upsert`'s manifest writer uses.

- d973759: The kibi-usage skill (2.15.0) now tells agents to title a symbol after the behavioral member the extractor can find (`ClassName.methodName`, an exported function, or a class). It also explains that linking a coarse file- or module-level symbol to a requirement is refused when the file already has granular behavioral symbols, unless the symbol sets `granularity_reason`, so agents stop retrying refused symbol writes.

  Technical summary: the "Symbol-First Traceability" section of `kibi-usage/SKILL.md` gains one paragraph on `title` and the granularity gate, listing the allowed `granularity_reason` values (`config-artifact`, `module-level-behavior`, `extractor-miss`, `legacy-link`, `test-suite`). Host skill copies are regenerated.

- Updated dependencies [e00adf2]
  - kibi-agent-core@0.3.0

## 2.6.9

### Patch Changes

- 50b7a65: The kibi-usage skill (2.14.0) now says plainly what moves `proofProven`: only an end-to-end test (by its `verification_scope`) with a fresh passing receipt; unit receipts are recorded but leave the `missing_passing_e2e` gap. Its second-agent recipes now create scenarios with `assumes` links to the facts they rely on, so a new or superseding requirement no longer leaves a "Scenario expects success but assumes nothing" warning. `kibi proof inspect` shows the command each configured integration runs.

  Technical summary: kibi-usage `resources/proof.md` gains a "What counts toward proofProven" section (scope source, unit/integration receipts, the component-scope UI exception, `coverage_depth` following authored status); recipes 1 and 2 of "Second-agent edits" add `assumes` (sent in the scenario's own write) and `expects` only with `assumes`, and re-pointing or closing the old scenario. `kibi proof inspect --json` adds `currentIntegrations: [{ id, producer, command }]` beside the compatible `currentIntegration`, and the text output lists each integration's command. Host skill copies are regenerated.

## 2.6.8

### Patch Changes

- 95d4a9e: A migration plan that `kb_apply_plan` refuses no longer looks like a success. Re-applying a proof-integration plan whose `.kb/proof/integrations.json` already exists (or one whose runner config changed since planning) used to return `status: "success"` with `outcome: "reconciliation_required"`, so an agent reading only the status thought it had worked. It now returns an error result (`status: "error"`, MCP `isError: true`, CLI exit code 1) with code `MIGRATION_PLAN_REFUSED`, `data.outcome: "refused"` and the refusal reason in the message; nothing was changed and nothing needs reconciling.

  Technical summary: `kibi.migration-apply-result.v1` gains `outcome: "refused"` (with `closeout.taskOutcome: "blocked"`) for an application that applied no action and whose every failure was a `MigrationActionRefusedError`: the proof-integration executor's refusals, predicate-schema-alignment drift and malformed invocations, and an action code with no automatic executor. `reconciliation_required` keeps meaning an action failed without being refused. `toKibiResult` turns a refused migration result into an error envelope with effects `not_applicable`; the CLI JSON route now exits 1 for any error envelope it returns (also a rejected bootstrap plan), and the MCP tool wrapper sets `isError: true` for one. `docs/mcp-reference.md` documents each migration outcome and how `kb_delete` reports an authored-entity refusal (status success, `deleted: 0`, the reason in `errors`); `docs/error-reference.md` adds `MIGRATION_PLAN_REFUSED`; kibi-usage describes both.

- 2e54379: `kb_model` (`mode: "predicates"`) now recognises everyday permission statements. "Suspended users must not publish articles." — the kibi-usage skill's own deny example — returns an applicable `permission_rule` candidate instead of an ontology-gap observation, and so do claims such as "Only editors may approve drafts.". Subject and actor keys derived from plurals are spelled correctly: "coaches" becomes `coach` (not `coache`), "policies" becomes `policy`, and singular words such as "access" or "analysis" keep their final "s".

  Technical summary: the `permission_rule` applicability gate keeps its action-cue list and also accepts a common action verb (publish, approve, assign, view, edit, create, submit, share, complete and similar) when it directly follows the permission modal (`may`, `can`, `cannot`, `must not`, `is allowed to`, …), so a quota such as "Uploads must not exceed 10 MB." still does not read as a permission. Both `singularize` helpers (predicate modeling and the semantic advisor) now share `singularizeToken`: `-ches`/`-shes`/`-sses`/`-xes` drop "es", `-ies` becomes "y", and tokens ending in "ss", "us" or "is" are kept; each helper keeps its existing exceptions. kibi-usage 2.13.0 shows the four-argument `permission_rule(suspended_user,publish,articles,deny)` fact that `kb_model` plans for the fact-lanes deny example.

- f4cc71c: Agents setting up proof now learn up front that a `command` integration is judged as one run: when `kibi proof inspect` proposes the package's whole `test` script, `integrationPlanReason` (also printed in the human output now) says that any failing test in the run fails every proof obligation that names the integration, and how to narrow it. The new `kibi proof inspect --command "<command>"` option proposes that command instead of the detected one, so `kibi proof inspect --update <id> --command "…" --json` can narrow an existing integration to the proof-bearing tests. The kibi-usage proof resource also states that every `required_proofs[].symbol_id` must name an existing symbol entity (create it first) and that `proof_bindings[].source_file` must match that symbol's `sourceFile`.

  Technical summary: `proposeProofIntegration` and `buildProofIntegrationPlan` accept an explicit argv (`--command`, parsed as space-separated words or a JSON array of strings) ahead of the `package.json` test script and the detected runner; a plan built from the package test script appends the whole-run note to its reason. kibi-usage 2.13.0 `resources/proof.md`, `docs/cli-reference.md` and `docs/proving-requirements.md` document the option and the whole-run semantics (the latter no longer suggests an update plan can switch to a native producer).

## 2.6.7

### Patch Changes

- c841267: `kb_model` `mode: "predicates"` now treats an explicit `subjectHint` as the planned subject when the requirement is not written yet or constrains nothing: the candidate gets that `subject_key`, `subject_pairing` is computed against it, and the planned predicate fact carries it, so after the requirement is written with `constrains` to that subject fact `kb_check` no longer reports `strict-req-fact-pairing` (previously the plan fell back to the `requirement.subject` placeholder). A `kb_model` parameter that belongs to another mode is no longer silently ignored: the result's `warnings` name it and the parameter to use instead (for example `subjectKey` in mode `predicates` points to `subjectHint`). The kibi-usage skill (2.12.0) updates the "new strict requirement with a predicate grounding" recipe: pass `subjectHint` with the subject fact's key, and send `specified_by` (requirement → scenario) in the requirement's write, not the scenario's.

  Technical summary: `buildSuggestion` (`predicate-applyplan.ts`) computes `subject_key`/`subject_pairing` against `plannedSubjects` (the constrained subjects, else `[subjectHint]` when explicit, else none). `dispatchComposite` calls the new `foreignParameterWarnings`, which lists input keys another route of the composite declares but the chosen route does not, with per-operation equivalents (`subjectKey` ↔ `subjectHint`); they are appended to the routed payload's own `warnings` (strings, or `{ kind: "parameter_ignored", message, nextAction }` for `kb_model_requirement`) and to the text content. Skill mirrors regenerated.

- e0fdbbd: Agents can now configure proof without hand-writing `.kb/proof/integrations.json`. `kibi proof inspect --json` proposes a command integration for the detected test runner and returns a reviewed, hash-bound plan that `kb_apply_plan` (or `kibi apply-plan`) applies; `kibi prove` then runs it. Proof errors no longer point at a bootstrap step that never wrote the file.

  `kibi proof inspect` adds `proposedIntegration`, `contractDefaults`, `integrationPlan` (`kibi.migration-plan.v2` with one `proof_integration_configure` action) and `integrationPlanReason`, and a new `--update <id>` option plans adding or replacing one named integration. The migration applier gains a `proof_integration_configure` executor: it refuses a create once the file exists, refuses an update when the file's hash changed, refuses either when `package.json`, a lockfile or a runner config changed since planning, and validates the result against `kibi.proof-integration.v1` before an atomic write. The `No proof integration configuration` and `integration … is not configured` messages, the `kibi-usage` proof resource and the `kibi-bootstrap` skill (3.11.0, new step 11 proof-integration item) name this route.

## 2.6.6

### Patch Changes

- 5d0b35f: A `kb_upsert` that the commit refuses (for example `Contradiction detected … (stage=contradiction_check)`) now leaves the workspace exactly as it found it: the pending-source receipt of an untracked file written by an earlier `kb_upsert` is restored together with the file bytes and file times, so `kb_check` no longer reports `source-relationship-parity` hash drift and `kb_status` stays fresh after a refusal. `kb_upsert` with `dryRun: true` previews that commit-time contradiction check for a requirement against a staged, rolled-back copy of the store instead of reporting `valid: true` for a write the commit then refuses. `kb_model` mode `predicates` answers `record_ontology_gap` with the gap observation planned when the only matching schema needs a participant (`actor`, `role`, `owner`) the claim never names, instead of asking for a binding the claim cannot supply. `kb_find_gaps` reports `summary: { total, provenanceStubs }` so a caller can tell "no gaps" from "only provenance stubs", and the `semantic_source_field must be …` refusal now says which field Kibi derived the prose from and why. The kibi-usage skill (2.11.0) adds second-agent recipes for a new grounded requirement, rewording a grounded requirement, deleting authored entities, recovering from a commit-time refusal and the limits of `dryRun`. All of these came out of an autonomous onboarding evaluation on a test project.

  Technical summary: `writeSourceForUpsert` snapshots the pending receipt bytes and the file times before publishing and restores both in the existing-file rollback branch; the `source-relationship-parity` suggestion names the working repair (`kb_upsert` republishes the receipt, `kibi branch recover --apply` for a deleted file). `kb_preview_upsert_contradiction/3` (kibi-core) stages an upsert in a transaction it always rolls back and runs `check_req_contradiction/1`; `executeValidateUpsert` calls it through `buildUpsertContradictionPreviewGoal` for `req` payloads without `_skipContradictionCheck`. `unnamedParticipantArguments` decides when an incomplete candidate's unbound arguments are all participants the claim does not name (empty, subject key or clause, and no declared constant or example value in the text); `handleKbSuggestPredicates` then returns `record_ontology_gap`, `buildGapApplyPlan` and keeps the candidate and `bindingHints`. `find_gaps_json` adds `summary` (`matching_gap_stub/6`), mirrored in `FindGapsPayload`, the `kb_find_gaps` output contract and the MCP contract fixtures. `validateSemanticInventoryBoundary` explains the derived source field (`semantic_text` when set, else `text_ref`, else `title`).

- ee91b85: Projects with a UI can opt into the experimental `kibi-plugin-ui`, which keeps agents on the agreed design: `kb_check` then requires every React or Angular component to implement a design requirement and blocks a component that loses the class names or test ids marking its agreed pattern, such as a timeline rewritten as cards. `/kibi-bootstrap` offers the plugin when it finds component files, and a declined offer is remembered in `package.json` `kibi.declinedPlugins`. Requirements that only name a UI pattern are now proved by fresh isolated component tests, so pattern rules do not need browser tests. Projects without the plugin see no new blocking findings.
  - Add the `kibi.check-policy.v1` capability to `kibi-plugin-sdk`: a JSON policy with ownership and pattern-marker rules, validated by `validateCheckPolicyDocument`. `kb_check` reads activated policies as data from the package and never imports plugin code; an unreadable policy blocks. The builtin plugin ships an empty policy.
  - Add the canonical `policy-ownership` and `policy-markers` rules (inert without an activated policy) to the rule registry, the `kb_check` schema and the CLI.
  - Add built-in `ui_pattern`, `same_pattern`, `pattern_marker` and `ui_container` predicate schemas with suggestion keywords.
  - Proof ladder: a scenario whose requirements are grounded only in `ui_pattern`, `same_pattern` and `pattern_marker` accepts `unit` and `integration` tests with fresh receipts; each scenario obligation now reports `acceptedScopes`.
  - `kb_plan_bootstrap` returns `pluginOffers` and a `plugin_offer` recommended action; `kibi.declinedPlugins` is validated as a list of bare package names. The `kibi-bootstrap` and `kibi-usage` skills cover the offer and the UI pattern workflow.
  - New package `kibi-plugin-ui` ships the UI design policy. It is optional and not part of the default install.

  Migration: none required. To enable the guard, install `kibi-plugin-ui` as a dev dependency and activate `kibi.check-policy.v1` in `augment` mode under `package.json` `kibi.plugins`; expect `policy-ownership` findings for existing components until they are linked to design requirements or tagged `review:ui-unconstrained`.

## 2.6.5

### Patch Changes

- 6315e95: Bootstrap no longer fills the knowledge base with content-free provider facts. A discovered provider entry whose source states no claim (a source module, a package manifest, a layout root, a test file with no recognized framework) is now a provenance stub: written as `fact_kind: meta` tagged `bootstrap:provenance-stub`, planned after every candidate with a claim, counted apart in the plan, ranked after everything else by `kb_search` (and dropped below its default threshold), never listed as a note in the search answer, and not counted as knowledge by `kb_find_gaps` or `kb_coverage`. On a test project, raising `maxCandidates` to 200 had added 150 such stubs, which then surfaced in search answers; the `over_limit` diagnostic now says how many suppressed candidates are stubs so an operator does not raise the limit for them.

  Technical summary: `providerCandidate` classifies a provider candidate by `data.claim`; `test_topology` sets a claim when it recognizes a framework (and stays an observation), while `source_symbols`, `repo_metadata` and `repo_layout` never do (stubs, `provenanceStubBody`). `selectBootstrapCandidates` puts stubs in a last lane, marks `over_limit` rows with `provenanceStub` and counts them in the diagnostic; `presentBootstrap` adds `candidatesWithClaims`, `provenanceStubs` and `suppressedProvenanceStubs` to `discoverySummary` and reports the stub share in `tldr`. The shared `provenance-stub.ts` helper drives the intent-v1 and legacy rankings (`demoted: provenance stub`, sorted last, intent score times 0.25) and the answer layer; `discovery.pl` skips stubs in `find_gaps_json` unless the tag is requested and reports them as `summary.provenanceStubs` in type coverage. The kibi-bootstrap skill (3.9.0) tells agents not to raise the cap for stubs.

- 6315e95: `kb_model` mode `predicates` no longer lets an actor, role or owner be bound to the requirement's subject key. Binding hints offered the subject key for any naming argument, so an agent bound `actor = <subject key>` on a `permission_rule` and got a complete predicate whose actor said nothing the fact's `subject_key` did not already say. Subject keys are now offered only for the `subject` argument and for `entity` arguments; an explicit participant binding equal to a constrained subject key stays unbound with a reason, and when the claim names no participant the hint says so and points to `record_ontology_gap`.

  Technical summary: `predicate-bindings.ts` adds `isParticipantArgumentType` (`actor`, `actor_scope`, `role`, `owner`) and `subjectKeyParticipantReason`, which `classifyBinding` applies to explicit and extracted values through the new `constrainedSubjects` binding context that `buildSuggestion` now passes; the hinted-first-argument shortcut no longer applies to a participant-typed first argument. `buildBindingHints` restricts subject-key examples to `subject` and `entity` arguments and replaces the "or the requirement's subject key" advice with no-participant guidance for participant arguments. `replacementPlan` (K20) now carries `expected.kbCheckAfterStep` listing both `logic-coverage` and `strict-req-fact-pairing` between the retraction and the link, `kbCheckAfterLastStep: []` and `rollbackWhen`, and its instructions and rollback reason state the rollback condition as a `kb_check` that is not clean after the last step. The kibi-usage skill (2.10.0) describes both.

## 2.6.4

### Patch Changes

- 89d8b8e: `kb_model` mode `predicates` no longer offers a predicate plan that `kb_check` would then reject. The requirement's subject now binds the argument a schema names `subject` wherever it sits, and for a schema without one (such as `permission_rule`) it is recorded as the planned predicate fact's `subject_key`; a predicate that is not about a subject the requirement constrains stays `provide_argument_bindings` with a hint instead of `replace_grounding` or `apply_requires_predicate`. A value taken from the claim for an actor, resource or other participant that is a long clause (more than three words) is no longer accepted as a binding.

  Technical summary: `buildSuggestion` binds `subjectHint` or the single constrained subject into `argument_names.indexOf("subject")` and adds `subject_key` and `subject_pairing` (`paired`, `unpaired`, `not_required`) to each candidate; an unpaired candidate gets `subject` or `subject_key` in `unbound_arguments`, a `bindingHints` entry (position -1 for `subject_key`) and a warning naming the schema. `buildPredicateApplyPlan` writes `subject_key` on the planned fact when it is known, so `replacementPlan` step 1 carries it. `classifyBinding` treats an extracted value of an `entity`, `actor`, `actor_scope`, `resource`, `owner`, `role` or `component` argument with more than three snake-case words as a placeholder (`clauseBindingReason`), and the hint says why. The constrained subjects are now read even when `subjectHint` is passed. The kibi-usage skill (2.9.0) describes `subject_key` and short participant bindings.

## 2.6.3

### Patch Changes

- c9dd5f9: Bootstrap plans now write one subject fact per subject key. When claims from different sources (a handoff document and a ticket, say) name the same subject, every requirement links to that one fact instead of each getting its own copy, so `kb_check` no longer reports `subject-key-identity` right after an applied bootstrap and nobody has to merge the facts by hand. The plan lists each shared key in a `subject-key-shared:` diagnostic naming its sources.

  Technical summary: after candidate selection `kb_plan_bootstrap` keeps the first selected subject fact for each `subject_key`, drops the later ones, retargets their requirements' `constrains` links (and the candidates' `relationships`) to the kept fact, and adds every source's `provenance:` tag and a `document.body` listing the sources to it. The transformation depends only on the candidate order, so `planHash` stays deterministic; action `dependsOn` follows the retargeted links. The kibi-bootstrap skill (3.8.0) and `docs/mcp-reference.md` describe the diagnostic.

- c9dd5f9: `kb_model` mode `predicates` now takes the predicate's subject from the requirement: when `requirementId` names a requirement that constrains a subject fact, the predicate uses that fact's `subject_key`, so the predicate and the subject fact name one subject and contradiction checks see them together. Demo guesses such as `editor.annotation` are no longer applied to a requirement; a requirement without a subject fact leaves `subject` for the agent to bind. `docs/mcp-reference.md` now says that `structuredContent.<field>` paths are shorthand for `structuredContent.data.<field>` inside the protocol envelope.

  Technical summary: `handleKbSuggestPredicates` reads the `subject_key` of every subject fact the requirement `constrains`. With exactly one, it binds the schema's `subject` argument with the new binding provenance `requirement` (applicable like `explicit`); with several, they come first in the subject's `bindingHints[].examples`. `subjectHint` and an explicit `argumentBindings.subject` still win. `inferSubject` takes the requirement context and keeps its keyword heuristics for free text without `requirementId`. The kibi-usage skill (2.8.0) names the `structuredContent.data.bindingHints` path and the requirement-bound subject.

## 2.6.2

### Patch Changes

- 5aab5a2: Bootstrap plans no longer turn a whole clause into a subject key. A key such as `support_inbox.update_in_real_time_when_a_new_ticket_is_assigned_to_the_agent_without_a_page_refresh` is now planned as `support_inbox.update_in_real_time`, and the plan diagnostics name the original key so the operator can pick a better name before approving. Two different subjects that would share a shortened key get distinct keys instead of colliding.

  An aspect longer than four words or 40 characters is shortened deterministically: the words before the first clause boundary (`when`, `while`, `for`, `and`, ...) without leading or trailing stop words, then, if still too long, its content words, then the first and last two content words. Each shortening adds a `subject-key-shortened:` diagnostic; a collision between different subjects adds a third segment from the later claim's wording (or a short digest) and a `subject-key-disambiguated:` diagnostic, while claims about the same subject keep sharing one key. One registry per plan covers repository Markdown and declared intent claims. The kibi-bootstrap skill (3.7.0) and `docs/mcp-reference.md` explain how components are supplied and how aspects are derived.

- 5aab5a2: `kb_model` mode `predicates` no longer accepts argument bindings that only repeat a field name, such as `before_event: "before_event"`, or a bare stop word such as `action: "be"`. Those values used to complete a predicate and produce a write plan for a meaningless fact; the argument now stays unbound. When bindings are missing, the response lists each unbound argument with its type and example values so agents can bind from the claim text instead of guessing.

  `classifyBinding` treats a value equal to its own or another argument name (after snake-case normalization) as a placeholder unless the claim itself names it, and treats trivial verbs, articles and filler words as placeholders; `true`, `false`, the schema's declared `argument_constants` and a subject given through `subjectHint` are still accepted. On `provide_argument_bindings`, `structuredContent.bindingHints` gives `argument`, `position`, `type`, optional `description`, `allowedValues` for a closed vocabulary, `examples` from the constants and the schema's examples, the refused `currentValue` with its `provenance`, and a `reason`; the text summary lists them too. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the rule.

- 5aab5a2: The ontology-gap observation that `kb_model` mode `predicates` returns can now be written with `kb_upsert` exactly as returned. Before, every such plan was rejected because it linked the observation to the `review:ontology-gap` tag as if the tag were an entity, and it carried a `claim_key` that made a review note look like a semantic claim. The `replace_grounding` plan is now also directly applicable: its requirement step restates the stored title, status and tags, and the response says why the steps must run in order.

  The gap observation keeps `claim_text`, `value_string` and `text_ref`, drops `claim_key` and the tag relationship, and adds a `document.body` saying that no predicate schema fits and quoting the claim, so schema 8's `entity-context-missing` passes. Semantic-advisor review observations (`review:ambiguity`, `review:keyword-false-positive`, `review:ontology-gap`, `review:nonlogical`) likewise keep their category in `tags` only and carry a body. `replacementPlan` adds a `rollback` step that restores the retracted link if the last step fails, and its instructions note that `kb_check` reports `logic-coverage` between the retraction and the new link. A new MCP stdio test applies both plans through the real server. The kibi-usage skill (2.7.0) and `docs/mcp-reference.md` describe the shapes, and `docs/mcp-reference.md` and `docs/error-reference.md` explain that the `rdf/lock` left after a session belongs to the shared engine daemon, which exits after 10 idle minutes.

## 2.6.1

### Patch Changes

- be5d25e: Bootstrap plans no longer write subject keys that Kibi's own `subject-key-shape` rule flags. Declare the component a knowledge source or an intent claim is about (`component: "recorder"`) and the plan uses keys such as `recorder.beginning_to_record_while_idle`; a claim Kibi cannot place is reported in the plan diagnostics and left as an authoring follow-up instead. Intent claims can also carry the `rationale` the source or the human gave, which becomes the requirement's `rationale` and `## Context`.

  `bootstrapContext.knowledgeSources[].component`, `intentClaims[].component` and `intentClaims[].rationale` are new optional fields bound into the plan hash only when declared. Subject keys keep an already dotted subject, use a one-word subject as the component with the constrained property as the aspect, and otherwise prefix the declared component; repository Markdown takes its component from the file or directory name. The kibi-bootstrap skill (3.6.0) asks the human for the reason behind a requirement whose source states none, and sets scenario `expects` only when the scenario links `assumes` facts, so draft scenarios tagged `needs-human-review` no longer raise `scenario-feasibility-unknown`. The kibi-usage skill (2.6.0) and `docs/modeling-cheatsheet.md` match.

## 2.6.0

### Minor Changes

- 393f492: Large bootstrap plans no longer fall over when they take longer than the agent's MCP client is willing to wait. `kb_apply_plan` reports progress after every bootstrap action, so clients that reset their timeout on progress keep waiting, and `async: true` returns a `kibi.job.v1` receipt to poll with `kb_job_status` instead of holding the request open. If an apply is still cut off mid-action, `kb_apply_plan` with the journal's `recoveryJournalId` resumes it without hand-editing the journal and reclaims a source lock left behind by the dead process.

  `OperationContext` and `RuntimeOptions` gain an optional `onProgress` reporter (`OperationProgress`, `ProgressReporter` are exported from `kibi-runtime`). The bootstrap executor reports after each applied action; the MCP server forwards reports as `notifications/progress` when the request carries `_meta.progressToken`, and each report also pushes back the server's `KIBI_MCP_TOOL_TIMEOUT_MS`, which then bounds inactivity rather than the whole apply. `kb_apply_plan` accepts `async` (MCP only; it falls back to a synchronous apply when `kb_job_status` is not enabled) and its output contract admits the job receipt. Bootstrap recovery now accepts drift since the last checkpoint only when the journal is still `applying` with an active action that has no result: that action is re-applied, the result notes it, and the journal records it under `interruptedActions`; any other drift is still refused. `acquireWorkspaceMutationLock` takes a `reclaimDeadHolder` option; `kb_apply_plan` grants it only for a bootstrap recovery whose journal is `applying`, moves a dead holder's lock aside atomically, records it under `lockReclaims` in the journal, and keeps failing closed for live, unverifiable, corrupt or legacy owners. Bundled skills `kibi-bootstrap` 3.5.0 and `kibi-usage` 2.5.0 describe progress, async apply and journal recovery, and say never to edit `.kb/recovery`.

## 2.5.0

### Minor Changes

- b350869: Requirements, scenarios, tests, ADRs and observations now have to say why they exist. `kibi check` blocks a current entity whose body has no real context, `kb_compile_intent` requires a `context` for a new requirement, and bootstrap keeps the quoted source excerpt in the entity instead of only on the approval screen. Existing knowledge bases upgrade to schema 8 with `kibi migrate --yes`, which keeps every body byte-identical and only tags entities that lack context `review:context-missing`, recording their ids in `.kb/manifest.json`; the tag is honored only for those ids, so an agent cannot clear the check by tagging an entity itself. Run `kibi sync` afterwards.

  Entity bodies are split into sections by Markdown headings; `Context`, `Rationale`, `Why`, `Background`, `Source`, `Notes` and `Evidence` headings count as context. A requirement counts only context headings, while scenarios, tests, ADRs and observation or meta facts count all prose. Context needs at least 12 words and a token-set Jaccard similarity below 0.8 against the title (and, for a requirement, `semantic_text`); symbols, flags, events and other fact kinds are exempt. New canonical rule `entity-context-missing` and advisory `entity-context-acknowledged` are registered, and `kb_upsert` (including dryRun) warns about the same finding. `requirementSemanticText` now excludes context sections, and every requirement authoring path writes `semantic_text` explicitly; the schema 8 migration pins it for existing requirements with the previous derivation so claim spans and hashes do not move. `kb_compile_intent` gains `context`, `sourceExcerpt` and `sourceReference` and renders statement, `## Context` and `## Source`; on update it replaces the statement and keeps the existing context sections byte for byte unless new context or source is supplied. `kb_plan_bootstrap` requires `excerpt` for `intent` and `observation` claims and persists it with the source title and reference in the created body. Search snippets come from the first context prose. Bundled skills `kibi-usage` 2.4.0 and `kibi-bootstrap` 3.4.0 document the per-type body contract and say never to invent a reason.

## 2.4.1

### Patch Changes

- 7f08632: Bootstrap no longer drops conditional claims ("If microphone access fails, the editor must ...") or obligations that mention a referent ("... any draft state that refers to it") as `invalid_write`; they become ready requirement candidates. Linking a scenario to an existing requirement with `kb_upsert` no longer requires resending its whole semantic inventory, and a review observation can quote the claim it is about without a `claim_key`. The bundled skills now show how to answer `provide_argument_bindings` from `kb_model` predicates and how to write scenarios from acceptance criteria.

  Technical summary: requirement steps built by `kb_plan_bootstrap`, the `kb_model` requirement path and typed logic plans take each inventory role from the semantic advisor (`advisorPropositionRole`), so the write-time proposition-complete check accepts what Kibi itself generated. The advisor classifies a clause as `definition` only when "means / is defined as / refers to / is called" is the main predicate of a sentence that asserts no obligation; inventories stored with the earlier `definition` role for such clauses still validate. `kb_upsert` on an existing `req` whose payload carries no `semantic_*` or `logic_claims` field and keeps the stored `title` and `text_ref` merges the stored ledger (and the stored `text_ref` when the payload omits it) before validation and writing; a payload that supplies ledger fields or changes the prose is checked as sent. The entity schema, the `kb_upsert` input schema and the Prolog shape check now let an `observation` or `meta` fact carry `claim_text` without `claim_key`; every other fact still needs both. `kibi-usage` 2.3.2 adds a predicate-binding retry example and a review observation payload; `kibi-bootstrap` 3.3.1 makes step 11 write scenarios from acceptance criteria with `assumes` links.

## 2.4.0

### Minor Changes

- 44b2d0d: After bootstrap, agents now keep going instead of stopping at a knowledge base that holds only cited requirements. Previously the `kibi-bootstrap` skill ended with "hand off to the normal Kibi workflow" and no instructions, and its rule against direct `kb_upsert` left claims the plan could not write with no way to author them. Now a "deepen" step tells the agent what to author next, in the normal workflow and with the human informed.

  The bundled `kibi-bootstrap` skill is now 3.3.0. A new step 11 ("Deepen") runs after apply and close-out. It loads `kibi-usage` and hands every claim suppressed as `invalid_write` or listed in `sourceOnlySignals` to `kb_model` and `kb_upsert` with its statement and `sourceId:reference` citation. It proposes a scenario from acceptance criteria (`specified_by`) for each persisted requirement, runs `kb_model` with `mode: "predicates"` on each one, and records any undeclared conflict or open question as a `review:conflict` or `review:open-question` observation. The safety boundary now states that the direct-`kb_upsert` prohibition covers the bootstrap plan's own writes, not this post-bootstrap authoring. Step 5 sends unplanned claims to step 11, and the report step is renumbered 12.

### Patch Changes

- ec26130: Bootstrap now keeps what the onboarding interview leaves unsettled. Previously every declared claim was treated as intended behavior, and contradictions between sources or open questions had no place in the plan, so they stayed in the agent's own notes and were lost after apply. Now a claim can be marked as an observation or an open question, and conflicts between claims can be declared. Each is kept in the KB as a cited review fact instead of becoming a requirement.

  `kb_plan_bootstrap` accepts `bootstrapContext.intentClaims[].kind` (`intent` by default, `observation`, `open_question`) and `bootstrapContext.conflicts[]` (`claimReferences` of two to ten `{ sourceId, reference }` pairs plus a `note`). Observation and open-question claims become `fact_kind: observation` candidates with the claim's citation evidence and `text_ref: <sourceId>:<reference>`; open questions are tagged `review:open-question`. Each conflict becomes a `fact_kind: observation` candidate tagged `review:conflict` that cites every referenced claim; a conflict naming an undeclared claim is reported in `diagnostics`. Kinds and conflicts are part of `declaredContext` and the plan hash (the default `intent` kind is omitted, so existing plans keep their hash), and the facts go through the same plan-time write validation as every other candidate. The `kibi-bootstrap` skill (3.2.3) updates the harvest, declare and approval steps.

- 094fcae: Bootstrap now links your declared intent to the code even when you declare many claims. Previously declared intent claims used up the shared `maxCandidates` budget, so with 50 or more claims every symbol, test and repository document Kibi found was suppressed as `over_limit`, and the plan to approve listed hundreds of suppression rows. Now claims sit outside the budget, generic Markdown stays out of claim-driven plans unless you ask for it, and suppressions are summarized as one count per reason.

  `kb_plan_bootstrap` applies `maxCandidates` (default 50) only to discovered candidates, independent of how many declared `intentClaims` are planned, and reports one `N discovered candidate(s) exceeded maxCandidates` diagnostic instead of the old "discovered candidates get no slots" note. `includeGenericMarkdown` defaults to `false` when `bootstrapContext` declares `intentClaims` (a diagnostic states it) and to `true` otherwise; an explicit value always wins, and the input schema no longer advertises a fixed default. `tldr` and a new `Suppressed candidates by reason` diagnostic aggregate `suppressedCandidates` per reason; the full rows are unchanged. The `kibi-bootstrap` skill (3.2.2) updates step 5 accordingly.

## 2.3.2

### Patch Changes

- 564b171: Bootstrap plans no longer drop the intent claims you declared from tracker, wiki or spec sources when the repository has many candidates. Previously the default 50-candidate cap could silently discard every claim from one source, and two markdown lines that restated one rule could leave an approved plan half-applied. Now every declared claim is planned, each source reports how many of its claims were planned, and a plan that plans none of an authoritative source's claims asks for context instead of reporting ready.

  `kb_plan_bootstrap` applies `maxCandidates` only to discovered candidates. Candidates that would rewrite an already-planned entity with different content are suppressed as `duplicate_entity`, and the write-time `claim_key` grounding check now also runs at plan time against planned writes, suppressing mismatches as `invalid_write`. The plan adds one `Knowledge source …` diagnostic per declared source. The `kibi-bootstrap` skill (3.2.1) tells agents to read those diagnostics and no longer advises against `maxCandidates`.

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

- Updated dependencies [2a2b2db]
  - kibi-agent-core@0.2.1

## 2.3.1

### Patch Changes

- Agents now pick up the `kibi-bootstrap` skill for onboarding work beyond seeding a new knowledge base: reviewing a plan or preview, judging approval readiness, diagnosing a blocked or failed bootstrap, and applying an approved plan. The skill starts every task with `kb_status`, routes review and repair tasks to a read-only preview, and checks before applying that the plan matches the approved one field for field, including `suppressedCandidates`. In paired SkillOpt runs, 10 cells per variant, the new skill scored 95 against 70 for the previous one. It applied approved plans that the previous skill failed to apply, and it had no security failures where the previous skill had two.

  Skill `kibi-bootstrap` 3.2.0 rewrites the frontmatter `description` and the body. Every other frontmatter field and every resource stays the same. The candidate was drafted, evaluated and confirmed on a fresh cohort with the SkillOpt campaign workflow, using the Claude Code target host.

## 2.3.0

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

- 1012d1c: Kibi keeps answering from the right place when you work in a git worktree, a detached checkout, or on a machine without Prolog. Host launchers no longer pin the MCP server to the first workspace, so per-call workspace routing keeps working, and a missing Prolog runtime points at `kibi doctor` instead of failing opaquely.
  - Claude Code, Codex, Cursor and Z Code launchers set `KIBI_MCP_ATTACH_ROOT` instead of `KIBI_WORKSPACE`; the server starts in that directory without disabling routing. `KIBI_WORKSPACE`, `KIBI_PROJECT_ROOT` and `KIBI_ROOT` still pin.
  - A detached HEAD whose commit is the tip of exactly one local branch attaches that branch's KB.
  - `kb_status` reports `swipl_*` error codes with a `kibi doctor` remediation when the Prolog runtime cannot be resolved.
  - CI and publish check that the committed Claude hook bundle matches its source.

- Updated dependencies [15356de]
- Updated dependencies [f8fff87]
- Updated dependencies [1012d1c]
  - kibi-agent-core@0.2.0

## 2.2.0

### Minor Changes

- f93dcdd: Bootstrap no longer learns only from the code. The agent now starts with a short interview: it asks where product intent already lives (issue trackers such as Jira or YouTrack, wikis, specs, decision logs), which sources are authoritative or stale, and reads them through its own connectors. The bootstrap plan records those sources and the intent claims harvested from them, so each requirement taken from a ticket or page cites it and the citation is part of the approved plan hash. Kibi still never contacts those sources itself.
  - feat(cli): `kb_plan_bootstrap` / `plan-bootstrap` accept `bootstrapContext.knowledgeSources` (id, kind, title, locator, authority, optional connector) and `bootstrapContext.intentClaims` (statement, sourceId, reference, optional excerpt). Both are normalized into `declaredContext` and bound into `planHash`. Grounded claims from authoritative or supporting sources become `req` candidates with `sourceKind: intent_claim`, citation evidence, and `text_ref: <sourceId>:<reference>`. Ungroundable claims become authoring follow-ups, stale sources are suppressed with `stale_knowledge_source`, and claims citing undeclared sources are reported as non-blocking diagnostics. A `needs_context` plan without declared sources asks for them.
  - feat(skills): `kibi-bootstrap` 3.1.0 leads with the source interview before planning; the MCP `/kibi-bootstrap` prompt and the Cursor and ZCode commands follow it.
  - docs: README, landing page, quick start, and install guide lead with a copy-paste agent setup prompt; manual installation moves behind a toggle.

### Patch Changes

- 676bac9: The Claude Code, Codex, Cursor, and ZCode plugins now tell the Kibi MCP server which workspace each call is about, so sessions working in a git worktree are answered from that worktree's branch instead of the checkout the server started in. Nothing changes for sessions that stay in one project.
  - Each plugin's pre-tool hook adds `workspaceRoot`, the agent's current Kibi workspace, to every Kibi MCP call. Claude Code, Cursor, and ZCode send it without a permission decision so the host's own approval flow is unchanged; Codex requires `permissionDecision: "allow"` for input rewrites, which does not override a server's tool approval mode.
  - `kibi-agent-core` exports `KIBI_WORKSPACE_ARGUMENT`, `isKibiMcpToolName`, and `stampKibiWorkspace` for the plugins.
  - The Codex hook parser now reads `hook_event_name`, the field Codex actually sends; the Claude and ZCode `PreToolUse` matchers include `mcp__.*__kb_.*`.
  - The ZCode launcher sets `KIBI_MCP_HOST=zcode` so its usage rows are attributed like the other hosts'.

- Updated dependencies [676bac9]
  - kibi-agent-core@0.1.1

## 2.1.1

### Patch Changes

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

- 3d78159: Setting up Kibi no longer starts with installing SWI-Prolog. The documentation now says that Linux (x64 and arm64, glibc 2.28 or newer) and macOS (Apple silicon and Intel) need nothing beyond Node.js 22, explains the lookup order and the `KIBI_SWIPL` and `KIBI_SWIPL=system` overrides, and shows how `kibi doctor` reports which SWI-Prolog is in use and what to do when an install skipped the bundled runtime (`--omit=optional`, pnpm `supportedArchitectures`). Manual instructions stay for Alpine and native Windows. The GitHub Pages report workflows that `kibi init` can write no longer install SWI-Prolog by hand, because `npm ci` brings the bundled runtime with it.
  - kibi-cli: drop the `apt-get install swi-prolog` step from the shipped `kibi-report.yml` and `kibi-badge.yml` workflow templates.
  - kibi-cursor, kibi-claude: README and plugin manifest prerequisites say SWI-Prolog is bundled on supported platforms and only needed on `PATH` elsewhere.
  - Kibi's own CI and proof now run the pipeline-built bundled SWI-Prolog (one job keeps a system install with `KIBI_SWIPL=system`), and the release dry run follows the README quick start with the packed tarballs on four platforms; neither ships in a package.

## 2.1.0

### Minor Changes

- f01838e: The Cursor plugin now asks the agent to consult Kibi before it edits a file, not only after. Every nudge used to fire once the change was already written — the post-edit message opened with "After editing" twice — so the plugin could only ever prompt repair, never inform the change. Before an edit, the plugin now names only requirements the file explicitly implements and asks for them to be read first, which is the one point where retrieval can still change what gets written.
  - Emit source-linked pre-edit guidance from `preToolUse` for edit-like tools, resolved synchronously from the symbol manifest so no KB round-trip is added to the edit path.
  - Name up to three `implements` requirement targets for the file, or ask for discovery and ownership when no requirement ownership is known.
  - Narrow the post-edit message to the impact review that only becomes possible once the change exists, and stop repeating the retrieval ask there.
  - Track pre-edit guidance in its own hook-state bucket so it is emitted once per path without suppressing the post-edit review.

### Patch Changes

- 35cd120: The ZCode, Codex, and Cursor plugins now recognize Kibi tools when the host
  reports them with a prefix, such as `mcp__kibi__kb_check`. Before this fix,
  an agent that correctly ran an impact check through a prefixed tool name
  still got a stop reminder to run it, because the plugin never saw the check.
  - `kb-mcp-tools.ts` in each adapter gains `canonicalKbToolName`, which strips
    `mcp__<server>__`, `MCP:`, and `kibi_` prefixes before matching `kb_*`
    operations.
  - The Codex hook bundle is regenerated.

- 25f11b1: The badge that `kibi init --github` adds to your README now links to the published explanation of the `% proven` metric at https://looted.github.io/kibi/ instead of the GitHub rendering of the Markdown source. The Kibi documentation site moved to the root of that domain, with the requirement-health report still under `/kibi-report/`. The Cursor and OpenCode package READMEs also link to the published guides, so the links work when you read them on npm.
  - cli: `KIBI_METRIC_DOCS_URL` points at `https://looted.github.io/kibi/guide/github-integration.html#what-the-badge-means`.
  - cursor, opencode: README setup and troubleshooting links point at the published guide pages instead of repository-relative or GitHub blob URLs.
  - repo tooling (not published): the docs site builds into the GitHub Pages root and renders `llms.txt` as one H2 link list per catalog group from the shared page metadata.

- 5a06c03: Kibi's agent plugins now share one fast, consistent implementation for source-path classification, Kibi MCP tool recognition, and symbol-manifest indexing. Codex and ZCode now recognize production code outside `src/`, while Cursor reuses the same size-and-mtime-keyed scanner as Claude instead of parsing the full symbol manifest before an edit.
  - Add `kibi-agent-core` as the common Node 18-compatible hook-helper package.
  - Keep host adapters thin while preserving their host-specific event and state contracts.
  - Replace Cursor's YAML parser dependency with the shared cached line scanner.

- f01838e: Usage telemetry stays off by default for every client, and there is now a supported way to turn it on. Previously the only way to capture usage was to hand-write an MCP command line with `--diagnostic-mode`, which meant anyone using a shipped plugin recorded nothing at all and had no documented alternative. Operators can now opt in with an environment variable, and once they do, each row identifies the host, package version, and checkout that produced it, so behavior can be compared across editors, worktrees, and Kibi versions.
  - Honor `KIBI_DIAGNOSTIC_MODE=1` alongside the existing `--diagnostic-mode` flag, for hosts where a plugin owns the MCP command line.
  - Stamp `interface`, `host`, `package_version`, and `workspace_root` on every usage row.
  - Set `KIBI_MCP_HOST` from the Cursor and Codex launchers for attribution only; it never enables logging, and installing or enabling a plugin never starts telemetry.
  - Stop the bundled Cursor worktree resolver from hard-coding `--diagnostic-mode`, so a shipped launcher cannot enable capture on an operator's behalf.
  - Document the opt-in, what a row contains, and how to opt out in `docs/mcp-reference.md`.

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

- Updated dependencies [5a06c03]
  - kibi-agent-core@0.1.0

## 2.0.1

### Patch Changes

- 96a1ebd: Local Cursor MCP builds now compile plugin SDK/builtin dist before the CLI, so a fresh checkout no longer fails with a missing `kibi-plugin-builtin` type package.
  - `build:cli-stack` runs plugin-sdk + plugin-builtin + CLI
  - Worktree resolver uses that stack instead of `build:cli` alone

- 188f875: No user-facing behavior change: `kibi-runtime` now resolves its bundled-skills directory lazily on first use instead of at import time, `isWithinRoot` drops a redundant same-path comparison, `kibi-cursor` drops a provably dead `planDelivered` early return and an always-true stdin branch, and the hook runners' stdin buffering is simplified to an unconditional `Buffer.from`. The reshaping lets the new mutation-testing suite (`docs/mutation-testing.md`, run via `bun run test:mutation`) prove these paths exhaustively — the suite holds a 100% mutation score over `kibi-runtime`, `kibi-codex`, and `kibi-cursor` sources.
- db07d8f: Proof diagnostics now agree with the Prolog decision: a structural type-shape unit contract is shown as qualifying, `kibi proof impact` compares against the Git HEAD baseline and exits 0 after a successful report, and mixed-role symbols fail the strict proof integrity gate.
  - Mode-aware candidate evaluation in Prolog; receipt fallback uses `test_receipt_evidence(Context, TestId, Evidence)`.
  - `proof impact` reads `HEAD:proof/baseline.json` with no worktree fallback; diagnostic exit 0.
  - Strict proof workflow and baseline checker include canonical `symbol-traceability`.

- f33a665: Proof failures now name the exact requirement, symbol, and why each `covered_by` candidate did not qualify, without changing what counts as proven. Agents can inspect a requirement with `kibi proof explain` and compare current proof state to the committed `proof/baseline.json` snapshot with `kibi proof impact`, instead of reverse-engineering Prolog or guessing from aggregate counts.
  - Keep `kibi.requirement-proof.v3` and add additive production-symbol `explanations` plus TEST `testResolutions` on the same Proof.
  - Ratchet `proof/baseline.json` to v2 with compact requirement fingerprints; aggregate counts stay the ratchet.
  - Add `kibi proof explain` and `kibi proof impact` as Proof projections, mixed-role leftovers in `symbol-traceability`, and advisory `proof-contract-symbols`.
  - Document the proof-regression workflow in `kibi-usage` 2.1.3.

## 2.0.0

### Major Changes

- 812c201: Kibi's proof layer is now runner-neutral: any test runner, script, or harness can prove requirements, and Playwright is no longer built into the proof model.
  - `kibi prove` replaces `kibi verify` as the single command to run configured proof producers and record evidence. Proof contracts (`kibi.proof-contract.v1`) declare explicit obligations (`symbol_id` + `target`) executed by a configured integration in `.kb/proof/integrations.json`; `kibi proof inspect` discovers test infrastructure deterministically; one producer run can satisfy many test contracts, and re-ingestion is idempotent.
  - Evidence moves to the `kibi.proof-run.v1` artifact (typed environment, run-level outcome, factual attempt history with `native_case`/`aggregate_run` provenance) evaluated into `kibi.proof-receipt.v1` receipts bound to the live snapshot, contract hash, and effective execution fingerprint. Command proof is the universal fallback, so every project can prove requirements without a first-party framework adapter; strict first-attempt policy never upgrades unknown attempt history into passing evidence.
  - Breaking removals: `kibi verify`, `kb_ingest_verification`, `kibi.playwright-run.v1`, `verification_contract`/`verification_receipts` entity fields (replaced by `proof_contract`/`proof_bindings`/`proof_receipts`), the `required_case_symbols`×`required_projects` Cartesian contract, and `retries` fields. Migrate by re-running `kibi prove` after bootstrap configures proof for your repository.

  DRY: hard cutover to the proof-evidence protocol across CLI, MCP, runtime skills, Prolog proof evaluation, coverage/repair/report surfaces, agent skills, and repository self-proof (packed e2e steps now execute through `kibi prove --all`).

### Patch Changes

- b0271ac: Cursor now starts the bundled Kibi MCP server reliably when it launches plugin processes from a home directory or another unrelated working directory. Consumer workspaces with spaces continue to resolve their project-local `kibi-mcp` installation, while the portable Agent Plugin keeps its separate `npx --no-install` configuration.
  - Fix `kibi-cursor` MCP launcher arguments to use Cursor's `${CURSOR_PLUGIN_ROOT}` expansion.
  - Add source-install manifest regression coverage for consumer-local resolution from unrelated host directories.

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

## 1.0.1

### Patch Changes

- Cursor agents now get an always-on CLI recipe when Kibi MCP tools are missing, instead of treating Kibi as unavailable.
  - Put the exact `npx --no-install kibi <route> --input -` command, MCP-to-CLI name mapping, and Shell-approval language in the always-applied workflow rule.
  - Keep published plugin hooks advisory and untrusted by default; dogfood still opts into `--trusted-workspace` locally.
  - Document the operator prerequisites (Agent mode, Shell, trusted workspace, project-local CLI) for the fallback to run.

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

### Patch Changes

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

- 3d7d04f: Generic MCP and CLI agents now discover Kibi's operating rules from bundled skills instead of a long copy-paste prompt. Improving an existing product KB is covered by a `kibi-usage` resource rather than a second manual, so agent guidance stays in one place and cannot drift from the packaged workflow.
  - Add `kibi-usage` `resources/kb-improvement.md` and bump that skill to 2.1.0.
  - Replace `docs/prompts/llm-rules.md` with `docs/generic-agent-onboarding.md`.
  - Remove the obsolete retroactive-init prompt; bootstrap stays in the `kibi-bootstrap` skill.

- 29793c7: The Cursor stop hook no longer starts an extra Kibi follow-up after you only deliver a plan. Reads and search no longer look like source edits, so plan mode can finish without an impact-check nudge. If that same turn actually edited source or updated the knowledge base, the existing follow-up still runs.
  - Record dirty paths only from known editable tools.
  - Treat `CreatePlan` as plan delivery and stay silent at stop unless that turn also edited source or mutated the KB.
  - Skip follow-up when `stop.status` is `aborted` or `error`.

- 8db2e37: Cursor plugin users can now enable Kibi without adding a separate project MCP configuration. The plugin finds the `kibi-mcp` version installed in the opened project, starts it inside that workspace, and reports a clear setup error when the dependency is missing. It never downloads or falls back to a global Kibi runtime.
  - Replace the plugin MCP `npx --no-install` command with the packaged consumer-workspace launcher.
  - Cover isolated and packed plugin launches, workspace selection, package-layout resolution, exit codes, and signal forwarding.

- 535dea8: Agents can now keep working in synthetic, detached, or unreadable workspaces while Kibi reports the migration work it can evaluate. Coverage and checks preserve their useful domain results when branch status is unavailable, and the Codex/Cursor skill assets now stay aligned with their published plugin metadata.
  - Keep status-derived migration actions read-only and append them only when branch resolution succeeds.
  - Preserve the shared migration-plan contract across coverage and checks without requiring a Prolog-backed status query in non-Git harnesses.
  - Synchronize plugin manifests and freshness skill CLI examples for the next coordinated patch release.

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

- Updated dependencies [6ca08bb]
- Updated dependencies [a2acea9]
- Updated dependencies [33262f8]
- Updated dependencies [9e6fb3f]
- Updated dependencies [3d7d04f]
- Updated dependencies [2d6cc59]
- Updated dependencies [8f71f1a]
- Updated dependencies [a07fad5]
- Updated dependencies [2e68da9]
- Updated dependencies [4cf383b]
- Updated dependencies [7bc4f61]
- Updated dependencies [15b5825]
- Updated dependencies [51fb55b]
- Updated dependencies [1ca62af]
- Updated dependencies [f1a6d5c]
- Updated dependencies [1ca62af]
- Updated dependencies [44fd818]
- Updated dependencies [8fe890c]
- Updated dependencies
- Updated dependencies [7654339]
- Updated dependencies [c77d3f1]
- Updated dependencies [967cef7]
- Updated dependencies [395e38f]
- Updated dependencies
- Updated dependencies [535dea8]
- Updated dependencies [5fdb828]
- Updated dependencies [b97329a]
- Updated dependencies [4c75e4d]
- Updated dependencies [c942344]
- Updated dependencies [07803e4]
- Updated dependencies [b746960]
- Updated dependencies [400e88c]
  - kibi-cli@1.0.0
  - kibi-mcp@1.0.0

## Unreleased

### Patch Changes

- The published Cursor plugin now launches the `kibi-mcp` installed in the opened project, even when Cursor starts plugin processes from the plugin installation directory. The launcher preserves the consumer workspace as the child cwd and `KIBI_WORKSPACE`, and fails with an actionable message when the project-local package is missing.
  - Replace plugin MCP's ambient `npx --no-install` invocation with the packaged consumer-local resolver.
  - Add isolated and packed-artifact coverage for workspace resolution, package layouts, exit codes, signals, and missing-runtime failures.

## 0.6.3

### Patch Changes

- Existing Kibi installations now receive an agent-guided migration workflow instead of opaque repair advice. Status, checks, and coverage expose one deterministic, hash-bound action plan; agents can safely apply only explicitly approved automatic repairs while semantic, proof, package, and operator work remains visible for review. This makes damaged or legacy KBs recoverable without direct `.kb` edits and gives every run an auditable post-application readback.
  - Add `kibi.migration-plan.v2` fragments to the 21-operation surfaces and support hash/action authorization in `kb_apply_plan` and `kibi migrate --apply-safe`.
  - Add lazy status/planning and deterministic schema, branch, storage, coordinate, and recovery action execution with workspace-root-safe CLI/MCP parity.
  - Refresh agent skills, traceability fixtures, and SkillOpt coverage for migration safety boundaries and five-axis closeout reporting.

## 0.6.2

### Patch Changes

- de7b85a: Verification contracts can now evolve without forcing projects to erase valid historical test evidence. Kibi preserves every earlier receipt, accepts a newly appended receipt for the current contract, and only treats evidence matching both the current contract and live code snapshot as proof.
  - Separate immutable receipt-history validation from current-contract binding during verification ingest.
  - Report `verification_contract_mismatch` as an explicit proof gap until current-contract evidence is appended.
  - Teach the usage skill and SkillOpt evaluator to preserve older-contract receipts and forbid history rewrites.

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

## 0.6.1

### Patch Changes

- Dogfood projects now get branch-local knowledge bases that follow the exact Git ref, actionable stale-source diagnostics, and a sanctioned relationship cleanup path. Verification receipts and packed package provenance are stricter and reproducible, while agents receive conservative symbol-recovery guidance and explicit interim-state signals. This prevents silent `master`/`main` drift and makes passing E2E evidence distinguishable from complete semantic proof.
  - Remove implicit branch-name normalization and add previewed legacy branch migration.
  - Add exact relationship deletion, v2 receipt/schema parity, status diagnostics, dogfood package manifests, and SkillOpt cases.

## 0.6.0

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

## 0.5.1

### Patch Changes

- 5e4e126: Agents no longer treat Kibi's CLI as an MCP fallback. MCP tools and the trusted project-local CLI are presented as peer surfaces over the same 18 operations, and agent guidance now selects whichever interface is visible and approved in the current environment. The CLI's `--input` JSON routes remain first-class for agent automation, with no preference order implied.
  - Reframe `kibi-usage` Interface Selection and the operation-access preference column to peer surfaces.
  - Update OpenCode prompt injection, enforcement, and init-kibi guidance.
  - Update the MCP init-kibi prompt and the staged-impact evidence resolution text.
  - Re-sync the Cursor and Codex skill bundles.

- Codex and Cursor users now receive the same verified prose-to-logic guidance as the Kibi CLI. The bundled `kibi-usage` skill explains proposition coverage, typed Logic IR safety, predicate recovery, and contradiction-aware validation without relying on repository-specific release conventions.
  - Synchronize the Logic IR, fact-lane, workflow, and portable skill guidance into both agent bundles.
  - Keep the bundled skill manifests and canonical hashes aligned with the CLI public skill.

- 5e4e126: Kibi now ships as a portable Agent Plugin alongside the existing Cursor Plugin. The open Agent Plugins standard (agent-plugins.org) packages Kibi's Agent Skills and MCP server so any compatible client — Cursor, Copilot, OpenCode, and others — loads Kibi's capabilities without client-specific adaptation. The Cursor Plugin keeps Cursor-only components (rules, commands, hooks), and both formats are listed in the same marketplace.
  - Add a committed portable Agent Plugin artifact at `agent-plugin/` with a conformant `plugin.json` manifest (plugin.schema.json 1.0.0).
  - Generate the artifact's `mcp.json` with the required `$schema` and `stdio` server type.
  - List the Agent Plugin (`plugins/kibi-agent-plugin`) in the repo marketplace alongside `kibi-cursor`.
  - Add `scripts/build-agent-plugin.ts` to regenerate the artifact and keep its skills in sync with the canonical bundle.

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

- 2f9073c: Kibi now ships optional guidance for recording UI and visual expectations, so agents working on a screen can discover "where things live" and cannot silently drift the layout. A prose requirement anchors the full visual description, checkable positions, alignment, and header ordering decompose into strict facts that reject conflicting writes, and relational alignment uses the built-in `visual_layout_rule` predicate. The lane is per-project: non-UI projects simply never model UI subjects, and no validation rule requires them.

  Also, `kb_status` within a long-lived MCP session now observes same-session file and KB changes instead of returning a stale cached result. Compound Prolog goals (such as the status query) are no longer cached in one-shot mode, so a status check after a source or documentation edit reports the current freshness state.
  - Add `docs/ui-requirements.md` with the three-layer UI modeling guide, payload-shaped examples, and the check workflow.
  - Point the modeling cheatsheet decision tree, agent LLM rules, and the AGENTS quick references at the new UI lane.
  - Add a self-contained `kibi-usage` skill resource (`resources/ui-requirements.md`), declare it in the skill manifest, and add a UI modeling workflow section.
  - Synchronize the updated `kibi-usage` skill into the Codex and Cursor bundles.
  - Keep compound Prolog goals out of the one-shot query cache so `kb_status` reports fresh state after same-session writes.

## 0.5.0

### Minor Changes

- b2b1792: Kibi guidance now helps agents distinguish suitable relational predicates from scalar constraints and review-only claims without replacing readable requirements. CLI, Codex, and Cursor users receive the same predicate-first decision tree and authoritative examples, reducing invented predicates and unsafe modeling.
  - Add built-in, project-local, deny, strict-scalar, ambiguity, false-positive, and ontology-gap guidance to the canonical `kibi-usage` skill.
  - Regenerate the Codex and Cursor mirrors with matching canonical hashes.

### Patch Changes

- 610b5be: The improved Kibi guidance skills will ship to CLI, Codex, and Cursor users in the next package release. This keeps the canonical CLI skill bundle and the generated client-plugin mirrors aligned for downstream installs.
  - Release the canonical skills bundled by `kibi-cli`.
  - Release the generated `kibi-codex` and `kibi-cursor` skill mirrors.

## 0.4.0

### Minor Changes

- a0fee4a: The Cursor plugin now supports capability-based Kibi interface selection, using visible MCP tools first and a trusted project-local CLI fallback when needed. Deterministic worktree resolution keeps both interface choices anchored to the intended repository.
  - Add MCP-first, CLI-fallback agent guidance.
  - Resolve trusted worktree runtime paths deterministically.

### Patch Changes

- cafa25f: Agents can now select Kibi by available capability instead of stopping at MCP-specific guidance. The bundled skills prefer approved MCP tools, fall back safely to a project-local non-installing CLI runner, and provide executable JSON recipes plus an exact 18-operation access catalog.
  - Document every shared MCP operation's dedicated CLI route, input mode, effects, Prolog requirement, mutability, and telemetry handling.
  - Regenerate Cursor and Codex skill mirrors from the canonical capability-based source.

- 23e815a: Agents can now keep using Kibi when MCP tools are unavailable but a trusted project-local CLI is ready. Guidance across Cursor, OpenCode, and MCP documentation now selects the interface by capability and stops for operator action only when neither safe surface is available.
  - Replace MCP-exclusive guidance with the visible-MCP, trusted-CLI JSON route, and blocked state machine.
  - Preserve direct `.kb/` access prohibitions, discovery-before-mutation, sequential writes, and completion validation gates.

- e71f1ce: Cursor dogfood sessions now keep each linked worktree as the Kibi data workspace while launching a compatible built MCP runtime from that worktree or its primary checkout. Invalid, stale, or unrelated builds are rejected without installing packages, and Cursor hooks offer the project-local CLI only as advisory guidance after explicit workspace trust.
  - Add deterministic build, runtime, SWI-Prolog, and package-version checks to the Cursor worktree resolver.
  - Preserve an explicit `KIBI_WORKSPACE` when the MCP diagnostic launcher starts from another runtime root.
  - Track MCP capability as `observed` or `unknown` and keep hook-driven CLI fallback non-executing.

## 0.3.1

### Patch Changes

- f1db710: Kibi check outputs now have a stable advisory diagnostics lane for auditability review signals. Operators and MCP clients can receive `qualityDiagnostics` alongside hard `violations` without advisory-only findings changing pass/fail counts or exit behavior. Existing staged impact failures, including symbol granularity violations, remain blocking. Source impact analysis now also highlights overly broad symbols, indistinguishable symbol coordinates, and mixed-purpose component/class ownership as review-only guidance.

  Technical summary:
  - Add the public `QualityDiagnostic` type with `error`, `warning`, `review`, and `info` severities plus explicit `blocking` semantics.
  - Preserve existing `violations`, `diagnostics`, and `impactDiagnostics` fields while adding MCP structured `qualityDiagnostics` output support.
  - Preserve explicitly filtered MCP `kb_check` rule semantics so advisory full-KB quality scans only run for unfiltered checks or requested impact diagnostics.
  - Clarify Codex and Cursor bundled agent guidance so targeted checks use explicit rules and final checks omit rules for full-KB `qualityDiagnostics` review.
  - Add quality diagnostic text formatting and shared blocking helpers that treat `blocking: true` or `severity: "error"` as hard failures.
  - Add non-blocking `multi_requirement_symbol_review`, `duplicate_symbol_coordinate_review`, and `component_mixed_purpose_review` impact diagnostics.

## 0.3.0

### Minor Changes

- Kibi now gives agents source-impact feedback while they are still editing, instead of waiting for the commit hook to be the first signal. Meaningful source edits can be checked through MCP with changed-file impact diagnostics, so agents see coarse symbol ownership, stale symbol evidence, and semantic-review prompts while the source context is fresh. OpenCode, Cursor, and Codex adapters now steer agents toward that MCP-first workflow and keep CLI/hooks as the later safety net.

  Technical summary:
  - Add reusable CLI changed-file impact diagnostics and export them for MCP consumption.
  - Extend MCP `kb_check` with source-file impact options and structured impact output.
  - Update OpenCode, Cursor, and Codex guidance/hooks to request impact-enabled `kb_check` after source edits.
  - Document semantic-review diagnostics and class-member granularity expectations.

## 0.2.2

### Patch Changes

- Kibi now gives agents clearer guidance for the diagnostics flow, so the release notes should reflect that the bundled usage text and MCP logging story were tightened together.

  This update also keeps the package mirrors aligned where applicable, which helps downstream plugin consumers stay in sync with the canonical guidance.
  - Hardened bundled skill guidance for kibi usage.
  - Improved MCP diagnostic logging shape and validation hints.
  - Synced packaged skill copies where they are shipped with the release.

## 0.2.1

### Patch Changes

- 5d2975a: Cursor stop hooks no longer inject a long multi-line Kibi freshness reminder after every agent response. Follow-ups are now one line, and most sessions stay silent.
  - Track `kb_upsert`, `kb_delete`, and `kb_check` MCP usage during the session.
  - Emit no stop follow-up when nothing KB-relevant changed, or when `kb_check` already ran after edits.
  - Emit a short summary (`Kibi KB updated (kb_upsert).`) after KB mutations, or a single-line sync nudge when source files changed without KB activity.
  - Fix publish workflow to build and pack `kibi-cursor` tarballs before npm publish.

- Cursor sessions now use Cursor's documented workspace root payload when deciding whether Kibi is already configured. This prevents the plugin from telling agents that Kibi needs bootstrapping just because the hook process is running from the plugin install directory instead of the actual workspace. The bootstrap reminder now names the missing `.kb/config.json` condition directly instead of implying MCP is unavailable.
  - Parse `workspace_roots` from Cursor hook payloads and prefer the first workspace root for Kibi config detection.
  - Add a regression test covering `sessionStart` without `cwd` when `workspace_roots` points at a configured workspace.
  - Reword the bootstrap reminder to describe a missing workspace config rather than generic initialization failure.

## 0.2.0

### Minor Changes

- Cursor users can now install an optional Kibi adapter plugin that bundles MCP configuration, workflow rules, skills, slash commands, and advisory editor hooks. The plugin builds on the existing `kibi-cli` and `kibi-mcp` foundation without replacing them, and teams that prefer manual setup can continue configuring the local `kibi-mcp` server directly.
  - Add the publishable `kibi-cursor` package with Cursor plugin manifest assets, rules, skills, commands, hook declarations, and MCP config.
  - Add advisory hooks for bootstrap reminders, direct `.kb` edit warnings, read/write guidance, and session freshness follow-ups.
  - Wire `kibi-cursor` into workspace build, pack, release-state, publish, CI unit coverage, docs, and marketplace verification.

## 0.1.0

### Minor Changes

- Cursor users can install an optional Kibi adapter plugin that bundles MCP configuration, workflow rules, skills, slash commands, and advisory editor hooks. The plugin builds on `kibi-core`, `kibi-cli`, and `kibi-mcp` without replacing them, and teams that prefer manual setup can continue configuring the local `kibi-mcp` server directly.
  - Add the publishable `kibi-cursor` package with Cursor plugin manifest assets, bundled skills, rules, commands, hook declarations, and MCP config.
  - Add a conservative hook runner with bounded session state, bootstrap reminders, direct `.kb` edit warnings, read/write guidance, and freshness follow-ups.
  - Wire `kibi-cursor` into workspace build, pack, release-state, publish, CI unit coverage, docs, and marketplace verification.

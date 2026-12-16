# Reading a hook snippet

On hosts where Kibi hooks are installed, a short block arrives when you read,
search, or edit code whose symbols are linked to requirements. It is projected
from `.kb/symbols.yaml`, not from the store, so it is a pointer to the
knowledge, never proof.

## Read and search rows

Before a file read, search (`Grep`/`grep_search`), or shell read (`cat`,
`sed -n`, `head`, `tail`, `grep`, `rg`), Kibi injects a compact block scoped
to the lines in view:

- `Kibi requirements linked to the code in view:` followed by one row per
  requirement: firm requirements first, at most 3 rows per event (up to 5 when
  a whole file implements that few), and 10 rows in a session. Each
  requirement is shown once per session; a firm one in view is shown again
  when a Kibi tool result already listed it. The row forms:
  - `- REQ-… [firm: ask before changing]: <title> — <symbol>; why: <reason>`:
    the code in view implements it. The reason is its recorded purpose,
    clipped; `no reason recorded` means ask the person why.
  - `- REQ-…: <title> — via <symbol> (<file>)`: the code in view calls a
    symbol defined elsewhere that implements it.
  - `- REQ-…: <title> — used by <symbol> (<file>)`: code that imports the file
    in view implements it, so a change here can break it.
  - A marker after the id: `[firm: ask before changing]`, `[exploratory]`,
    `[firm, in doubt: <sha> changed …]` (a commit changed the code after the
    rule was recorded: read the change before relying on the row), or
    `[firm, contradicted]` (the code is recorded as contradicting the rule:
    ask the person which holds).
- When a whole file implements more than five requirements, Kibi summarizes it
  in one line: `- <path> implements N requirements: REQ-…; reading a line
  range narrows them to the code in view.`
- `These are the rules of the code in view, not every rule of the task:
  kb_search the task for the others. kb_query({id:"<id>", includeBody:true})
  gives a requirement's full text and why it exists.` A row governs your
  request only if its statement covers the behaviour asked for; a neighbour
  that sounds close (a rule on resending when you were asked to remind) is not
  the rule. When you ask the person about one, name what differs.
- A row ending `(rests on: "…")` shows what that rule was recorded on. When
  the task touches that condition, raise it before changing code.

## Edit snippets

Before an edit to a file whose symbols are linked to requirements, Kibi shows
the richer edit block. Each line answers one question:

- `Kibi knowledge for <path> (symbol manifest):` and the `- REQ-… — <symbol
  titles>` rows: the requirements the file's symbols implement, lead
  requirement first. Read the lead requirement with `kb_query({id})` before
  changing behavior; add `includeBody: true` to see its authored prose, and
  fix a stale sentence there with `kb_upsert` `document.body`.
- `REQ-… must keep true: <claim>` (edit only): what the lead requirement
  requires, as the claims its facts model (with the operator and members,
  such as "The greet function must not call console.log") or, without
  them, its own statement. An edit that breaks one of them is a requirement
  change: ask before changing the rule (see Decision firmness in
  `resources/recording.md`), and never
  code around the fact.
- `Decision: ADR-…` (edit only): the decision behind the lead requirement.
- `Covered by: TEST-…` and `Test code for: …`: the tests that prove the
  file's symbols; run or update them with the edit.
- `The edit is inside <symbol>, which implements REQ-…`: the symbol the edit
  lands in.
- `Next layer: …`: the exact `kb_query` and `kb_search(... sourceLocations)`
  calls that return the full detail.
- The `kb_check({changed:true, sourceFiles:[…]})` line (edit only): the
  commit gate's verdict on the edit. Run it once, after the linked tests and
  before your final message, for all the files you changed. The Stop hook
  reminds you once per session of files edited without it.
- `symbol_semantic_review_needed` from `kb_check`, naming a linked TEST: run
  that test. It is a prompt to check the behaviour, not a finding to report.

A file already shown this session gets only the one-line `Kibi: this edit to
<path> is inside <symbol>` update; the facts and tests from its first snippet
still apply. `Kibi: no symbol in <path> is linked to a requirement yet` means
the file is unowned, not that no rule covers it. When the note names
requirements whose titles share the path's words, `kb_query` each one and
treat a match as the governing rule; otherwise find it with `kb_search` and
`sourceLocations`. Link the symbol that implements it (for markup, the
component that renders it) with `implements` through `kb_upsert`. Without a readable manifest (`Kibi: the hook could not read
.kb/symbols.yaml`) snippets are off for this session; `kb_query({sourceFile})`
still answers and `kibi sync` regenerates the manifest. The search tip and the
`.kb/` note appear once per session and need no action.

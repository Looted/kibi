---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: new -->

**Read and search hooks name the rules of code the lines in view call.** A handler that calls a function a requirement is linked to now gets that requirement's row too, in the hooks of every host, even though the function is defined in another file.

The row reads `- REQ-x: title — via assertWithinRefundQuota (quota.ts); why: <first sentence of the reason>`. It is shown once per session, within the same per-event row cap and the session's row cap as the other rows. A requirement linked only to a setting is named too when the code in view reads one of the setting's object keys (six characters or more) as an identifier or through a property chain such as `config.orders.limits.maxRefundsPerDay`; the row then reads `via maxRefundsPerDay (orders.ts)`. Hooks still never search the store by text: only names that equal an indexed symbol of another file count.

Technical summary: `config-settings.ts` holds the configuration-file predicate and the setting-key reader that `kb_record` and `kb_upsert` share with the hooks; `resolveReadViews` scans the identifiers on the lines in view (the matched lines of a search, the range of a ranged read, or the whole file) and attaches the symbols with current requirements they name as `ReadView.called`; `readContext` adds their rows after the in-view and busy-file rows. Identifiers under four characters, symbols the viewed file defines, and names defined in more than one file are skipped, at most eight symbols are taken per file, and a file with no linked symbol of its own is now a view when it calls one. A search that qualifies too many requirements stays silent, called rows included.

Called rows use a compact form so that they fit one event beside a long row of code in view: the firmness marker drops the doubt detail (`[firm, in doubt]`; the full text stays on the in-view rows and in `kb_query`), the title is short, and the reason is cut to an even share of what the event has left. A row that still does not fit is skipped and the next one is tried. They are tried setting keys the lines in view read first, then functions those lines call, then whole-file references; inside a group firm first, then the requirement whose title shares more words with the name, then the symbol shared by fewer requirements, then by id.

A function counts only when the lines in view call it (`name(` or `.name(`), not when they merely mention it, and type shapes, schemas and names ending in `Schema`, `Type`, `Props` or `Dto` never name a row. A configuration object usually implements several unrelated requirements, so a setting key is attached to a requirement only when the two are each other's best match by shared name words (camelCase and snake_case split, plurals made singular, at least two words, ties kept): the key's best requirement, and the requirement's best of all the keys of its configuration object, whether the lines in view read them or not, on every path (ranged read, whole file, search matches). A requirement already shown for the code in view is not repeated as a called row.

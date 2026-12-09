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

The row follows the rows of the symbols defined in view and reads `- REQ-x: title — via assertDailyQuota (src/quota.ts); why: <first sentence of the reason>`. It is shown once per session, within the same per-event and per-session limits as the other rows, but unlike a row for code in view it also answers to the session's character budget. A requirement linked only to a setting is named too when the code in view reads one of the setting's object keys (six characters or more) as an identifier or through a property chain such as `config.orders.limits.maxRefundsPerDay`; the row then reads `via maxRefundsPerDay (src/config/orders.ts)`. Hooks still never search the store by text: only names that equal an indexed symbol of another file count.

Technical summary: `config-settings.ts` holds the configuration-file predicate and the setting-key reader that `kb_record` and `kb_upsert` share with the hooks; `resolveReadViews` scans the identifiers on the lines in view (the matched lines of a search, the range of a ranged read, or the whole file) and attaches the symbols with current requirements they name as `ReadView.called`; `readContext` adds their rows after the in-view and busy-file rows. Identifiers under four characters, symbols the viewed file defines, and names defined in more than one file are skipped, at most eight symbols are taken per file, and a file with no linked symbol of its own is now a view when it calls one. A search that qualifies too many requirements stays silent, called rows included.

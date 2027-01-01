---
"@getkibi/cli": minor
"@getkibi/agent-core": minor
---

<!-- release: new -->

**Firm-edit findings name the verdicts you can record.** `kb_check` lists, for each symbol it asks you to review, the verdicts `kb_review_firm_edit` accepts now and why, and a review refused over its verdict or a missing question comes back with the review to send instead, or says that Kibi has none to send. <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::kb_check names what the review accepts and why, for each symbol --> <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::keeps on code older than the rule becomes the assumption -->

### Technical summary

- The result of `kb_check` with `changed: true` carries `firmEditReviewVerdicts`, and a finding whose symbol takes no `keeps` offers an assumption to fill in place of a `keeps` review. <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::kb_check names what the review accepts and why, for each symbol -->
- A `holds` with nothing to confirm is refused with the `contradicted` call to send first and the `holds` call to send after it. <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::an early holds gives the contradicted call, then the holds call -->
- A refusal over a missing `conflictQuestion` names the field, and a `keeps` or `contradicted` review without the statement version quotes each clause of the statement. <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::an assumption without its question names the field --> <!-- test: packages/cli/tests/consumer/firm-edit-verdicts.test.ts::a keeps without the version quotes each clause the note attests to -->
- A verdict placeholder, in a retry or after an unknown verdict, lists only the verdicts Kibi takes for that symbol, and a retry says why a `keeps` beside a contradiction was left out. <!-- test: packages/cli/tests/consumer/firm-edit-retries.test.ts::lists only what Kibi takes for the symbol --> <!-- test: packages/cli/tests/consumer/firm-edit-retries.test.ts::leaves out the keeps of a requirement it also contradicts -->
- A `kb_check` result cut to the size budget keeps the accepted verdicts of every symbol it asks a review for, grouped by verdict list when the list is large.
- Every verdict a retry offers is checked beside the rest of the call: a second review of one requirement and symbol is refused and dropped, and one call is never offered both a `keeps` and a `contradicted` of one requirement. <!-- test: packages/cli/tests/operations/firm-edit-verdicts-inprocess.test.ts::a keeps and a holds of one symbol -->
- A call refused for a sibling-rule verdict has its firm-edit reviews checked in the same refusal. <!-- test: packages/cli/tests/operations/firm-edit-verdicts-inprocess.test.ts::a sibling verdict beside a contradiction of the same symbol -->
- The note before a firm edit no longer lists verdicts: after the edit, `kb_check` or the refusal names the ones Kibi takes for each symbol. <!-- test: packages/agent-core/tests/decision-guard.test.ts::fills every field but the verdict, the note and the statement version -->

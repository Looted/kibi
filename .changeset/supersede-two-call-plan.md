---
"@getkibi/cli": minor
"@getkibi/core": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**`kibi supersede` replaces a requirement in two calls and moves everything that pointed at it.** The first call takes the old requirement, a new id, the statement, the reason and where it comes from, writes nothing and returns a hash-bound plan: the new requirement with its `supersedes` link and the old firmness, reason and assumptions carried over, the old one closed, every implementing symbol, scenario and test re-pointed with the old edges removed from the store, the relationship shards and the symbol manifest, facts cloned for clauses whose text is unchanged, the tests to prove again, and every source line that tags the old requirement. The second call sends the plan's `approvedPlanHash` and writes everything or nothing. Source files are never edited, and proof receipts are never changed. A link the plan neither moves nor finds in `keep` blocks it, a firm rule needs the person's words, and a stale hash writes nothing.

Technical summary: `operations/supersede/inventory.ts` reads every reference to the requirement from the shards, the symbol manifest, authored front matter, test proof fields and tracked source lines, without the store. `plan.ts` turns that into a `kibi.compile-plan.v1` body with `retractions`, byte-exact source writes and a `supersede` report; `execute.ts` applies it through `executeApplyPlan`, whose store commit now retracts the plan's relationships in the same transaction (`kb_commit_upsert_batch/3`) and whose file writes can render steps over a prepared source write. `kb_supersede` joins the operation catalog (28 operations) as a CLI route; the MCP tool list is unchanged. The `kibi-decisions` skill recipe for superseding a rule now uses the two calls.

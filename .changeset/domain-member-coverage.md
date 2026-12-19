---
"@getkibi/agent-core": patch
"@getkibi/mcp": patch
"@getkibi/core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
---

<!-- release: behaviour -->

**A requirement that names the members of a domain the code defines must cover every member, and the KB schema moves to 23.** A set fact can now carry `domain_source` (the symbol whose export holds the domain: hosts, operations, routes, statuses) and, for a list of records, `domain_field`. The new blocking rule `domain-member-uncovered` then reports the requirement when the code gains a member the fact does not name, when the fact names one the code dropped, or when no passing test of the requirement records a case witness for a member; `kibi check --staged` refuses the commit that adds the member to the code even though no requirement changed. The proof ladder holds the requirement to the same witnesses: a new `domainCoverage` stage reports `domain_member_unwitnessed` (a named member without a witness) and `domain_member_unnamed` (a member the code has and the fact does not name), so `kb_coverage` shows the requirement as neither tested nor proved until the fact names every member the code holds and a passing, fresh receipt witnesses each. The commands that run the ladder read each domain once and pass it in the proof bindings. Run `kibi migrate` once; it rewrites no file and only records schema 23. A Kibi release before this one ignores `domain_source` and checks nothing, so upgrade every machine, hook and CI job on the project together.

Technical summary: `LATEST_KB_SCHEMA_VERSION` is 23 and the migration plan gains the no-op step `domain-coverage-v23` (22 to 23), which sets `schemaVersion` in `.kb/manifest.json` and prints the "Schema 23" note (`domainCoverageNote`). The rule reads each export the way an `exhaustive` certificate's `domain_source` is read (Kibi imports the file; the export is the symbol's title) and takes the witnesses from the current, passed receipts of the tests the requirement's scenarios reach (`kibi.case-witness.v1` with the fact's `subject` and `property` and a `value` that is, or lists, the member; an `error` outcome does not count). Receipts older than the code carry no observations, so they defer the witness check until the next `kibi prove`; the names are judged regardless, and `kibi check --fresh-evidence` does not defer. A domain that cannot be read is itself a finding. The commit gate judges the requirements a commit stages, those bound to a domain fact it stages and every requirement whose domain lives in a staged file, at Kibi level `test`, and reads each domain from the staged tree (never the working tree), so a partly staged change is judged as committed. Only the domain's file and the files it imports are copied out of the index, so the read costs the same in a repository of any size and ignores `export-ignore`; a staged change to a file the domain imports (a list it spreads, the target of a symlinked domain file, a deleted import) brings the requirement into scope, and the file a domain is read from comes from the staged `.kb/symbols.yaml`, so a commit that moves the domain file is judged at its new path before `kibi sync`. A fact without `domain_source` is a plain set and nothing compares it with the code. The `kibi-usage` skill gains a section on declaring a domain and witnessing its members.

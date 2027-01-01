---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/mcp": minor
"@getkibi/runtime": minor
---

<!-- release: new -->

**Diagnostic rows record what each search returned.** With diagnostic mode on, a `kb_search` row lists the returned ids in rank order, the governing requirements, the files and models used, how the leading decisions were ranked, and the commit searched. <!-- test: packages/mcp/tests/diagnostic-dir-e2e.test.ts::CLI and MCP rows record what the search returned -->

### Technical summary

New row fields: `search_inputs`, `search_results`, `search_answer`, `search_versions`, `search_ranking`, `kb_commit` and `kb_dirty`, built by one function for the CLI and MCP writers. Lists hold 30 entries at most. The search results are the same with diagnostic mode on. <!-- test: packages/mcp/tests/diagnostic-dir-e2e.test.ts::search answers are the same with diagnostic mode on -->

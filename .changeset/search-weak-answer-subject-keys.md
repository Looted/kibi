---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: new -->

**Weak search answers name the subjects of their cards.** A weak or low-confidence `kb_search` answer now lists up to eight subject keys of the cards it returns, so a question asked in other words than the knowledge base uses can be matched to a card.

The sentence is part of the answer's text and of `notes`, on the MCP and CLI routes. Cards with no subject fact add no key, and it takes no model.
<!-- test: packages/cli/tests/search-subject-keys.test.ts::names the cards' subject keys in the text and the notes of a weak answer -->

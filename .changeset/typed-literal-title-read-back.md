---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**An update that sends only some properties no longer corrupts a requirement's title.** A title with an unclosed parenthesis inside its quotes (for example one cut short with an ellipsis) was read back from the store as the text `^^("...",'...#string')` and written to the requirement file in that form; each further update wrapped it again. Kibi now reads such a title back as plain text, and a title already wrapped this way is unwrapped on its next update.

Technical summary: `parsePrologValue` counted parentheses without regard to quotes when it looked for the end of a typed literal `^^(Value, Type)`, so a quoted `(` that never closed left no end, the literal was taken as one part and returned whole. The end is now found with quote-aware matching, and a string-typed literal whose text is itself a typed literal is unwrapped.

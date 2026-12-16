---
"@getkibi/plugin-builtin": patch
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**Editing a plain comment in firm code no longer asks for a review.** In JavaScript and TypeScript, `kibi check --staged` leaves out a plain `// ` prose comment when it decides whether a commit edits code that implements a firm requirement, so renaming a requirement id inside such a comment, or adding, removing or rewording one, needs no receipt. The check lists each file where it did so in a non-blocking `firm_edit_comment_only_skipped` note. A comment is plain only when it is `//` and a space followed by prose with none of `@ # : + ! =` and none of the words `ignore`, `disable`, `enable`, `pragma`, `eslint`, `biome`, `prettier`, `stryker`, `v8`, `c8`, `istanbul`, `vite`, `webpack`, `ts-`, `region`, `fallthrough` and similar tool words. Block and documentation comments, decorators, directive comments (`// @ts-expect-error`, `/* #__PURE__ */`, `// TODO: ...`) and comments above a file's first declaration still count as code. A file that cannot be read reliably (an unclosed string, or JSX) and every other language are compared line by line as before.

Behaviour changes to know about: a declaration's span now starts at its first decorator or its JSDoc comment instead of at its name, so editing either now counts as editing the declaration, and its stored coordinates move (`kibi sync --refresh-symbol-coordinates` rewrites them). A firm-edit receipt is bound to the code without plain comments, so it survives a later comment edit; a receipt recorded before this release for code that has plain comments asks for one more review.

Technical summary: the declaration lexer moved from `cli/src/traceability/staged-declaration-change.ts` to `agent-core/src/declaration-text.ts` (`normalizeDeclarationText` is unchanged and re-exported) so the hosts' pre-edit hooks hash code the way the commit gate does. `firmEditCode`, `firmEditFile`, `firmEditOwnCode` and `plainCommentOnlyEdit` in `agent-core/src/firm-edit-review.ts` compute the receipt hash and the comparison, receipts may carry `codeLines` and `stripFrom`, and `cli/src/public/impact/firm-edit-code.ts` is the one place the gate and `kibi review-firm-edit` read code from. `ts-morph-extractor.ts` and `ts-morph-enrichment.ts` start spans with `declarationStart`.

---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**Plain comment edits skip the firm-edit review in more languages.** Adding, removing or rewording a plain line comment or a plain one-line block comment in code under a firm requirement needs no review in JavaScript, TypeScript and the other languages Kibi reads declarations from. <!-- test: packages/cli/tests/commands/check-staged-comment-languages.test.ts::a reworded or removed plain line comment needs no review in any language --> A receipt recorded earlier for code outside JavaScript and TypeScript that holds plain comments, or for any code that holds plain one-line block comments, asks for one more review.

Technical summary: a comment is plain when its marker (`//`, `#`, `--`, `%`, `/*`, `<#` or `--[[`) is followed by a space and prose with no directive punctuation or tool keyword. Tool and documentation comments, multi-line block comments and comments above a file's first declaration still count as code; ordinary comments that godoc, RDoc, YARD, terraform-docs, PowerShell help, LDoc or shdoc read are documentation. <!-- test: packages/cli/tests/commands/check-staged-comment-languages.test.ts::a tool or documentation comment and a code change still ask --> Where the reader cannot tell for certain where a file's comments are (a shell or Ruby heredoc, an unclosed string, a `.pl` file that is not clearly Prolog), the whole file is compared as written. CSS, SQL and other files Kibi reads whole are compared as written too.

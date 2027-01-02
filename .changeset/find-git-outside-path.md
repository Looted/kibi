---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/opencode": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/pi": patch
"@getkibi/dsh": patch
"@getkibi/openclaw": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: fix -->

**Kibi finds an installed Git that is not on `PATH`.** A Git installed after the terminal or app started no longer makes Kibi refuse: it uses the Git in the usual install folders. <!-- test: packages/cli/tests/consumer/outside-git.test.ts::a Git missing from PATH is found at an install location and used -->

Technical summary: when `git` is not on `PATH`, Kibi looks in fixed install locations (on Windows also the Git for Windows registry entry), never in the current directory or the workspace, <!-- test: packages/agent-core/tests/git-executable.test.ts::never reads the current directory through a relative PATH entry --> and adds the folder of the one that answers `git --version` to the end of its own `PATH`. With `git` on `PATH` it runs nothing extra. <!-- test: packages/agent-core/tests/git-executable.test.ts::with git on PATH it runs nothing and changes nothing --> When none is found, Kibi still refuses with `GIT_NOT_AVAILABLE`, and the message now says what to do next. <!-- test: packages/cli/tests/consumer/outside-git.test.ts::a Git missing from PATH is found at an install location and used -->

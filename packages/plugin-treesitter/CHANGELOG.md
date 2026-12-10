# kibi-plugin-treesitter

## 6.0.1

### Patch Changes

- 01d37e5: The install commands Kibi prints now use the package manager your project already uses. `kibi doctor`, `kibi init`, the bootstrap plugin offers, the SWI-Prolog bundle messages, plugin install problems and the tree-sitter grammar pack hints name `pnpm add -D`, `yarn add -D` or `bun add -d` for a project with that lockfile, or its `packageManager` field, instead of npm, so following them no longer leaves a second lockfile. A workspace member uses the lockfile at its workspace root, and a project with none still gets npm.
- 01d37e5: Upgrading a project from the unscoped `kibi-cli` packages to `@getkibi/cli` now tells you what to run. The update notice and `kibi doctor` name the command for the way Kibi was installed and, when the old `kibi-cli` is still in the project, remove it first so the old version does not keep the `kibi` command. The notice keeps its own cache file, so it no longer reads the older release's answer, `kibi --version` and the fresh-clone messages name `@getkibi/cli`, and a configured plugin or grammar pack whose installed copy predates the move to the scoped name is reported with the command that replaces it instead of failing as missing.

## 6.0.0

### Minor Changes

- All Kibi npm packages now publish under the `@getkibi` scope (`@getkibi/cli`, `@getkibi/mcp`, `@getkibi/core`, `@getkibi/swipl`, the host packages, plugins and grammar packs). The commands (`kibi`, `kibi-mcp`), the MCP Registry server id (`io.github.Looted/kibi-mcp`) and the KB format are unchanged. Move a project by replacing the old packages with the new ones; the install guide's "Moving to @getkibi packages" section has the steps.
  - This release publishes the old unscoped names one last time as forwarding packages that install and run the matching `@getkibi` version (`kibi-cli`, `kibi-mcp`, the host packages and the plugins), so `npm update` moves an old install onto the new code. Running `kibi` or `kibi-mcp` through one prints a one-line notice on stderr; `KIBI_SILENCE_MIGRATION_NOTICE=1` hides it. `kibi-core`, the `kibi-lang-*` grammar packs and the SWI-Prolog platform packages have no code to forward and get no new version. Every old name is marked deprecated on npm with a link to the guide.
  - The Claude Code, Codex, Cursor, ZCode, Vibe and Antigravity launchers and the MCP workspace router find `@getkibi/mcp` and still accept a project that installs only `kibi-mcp`.
  - `kibi-plugin-*` and `kibi-lang-*` names in `package.json` `kibi.plugins`, `kibi.declinedPlugins` and `kibi.declinedLanguagePacks` are read as the matching `@getkibi` package, and a plugin installed only under its old name loads from the `@getkibi` package it forwards to.
  - The OpenCode plugin reads `@getkibi/opencode` and `kibi-opencode` entries in `opencode.json`, updates the package the entry names, and tells a `kibi-opencode` entry to switch.
  - The Codex and Cursor packages declare `@getkibi/cli` and `@getkibi/mcp` as peer dependencies.

### Patch Changes

- 9b05bd9: The Kibi documentation site moved to https://getkibi.dev. Package READMEs, every package's npm homepage field, plugin manifests, the bundled skills, the telemetry notice and `kibi telemetry status`, and the badge link `kibi github init` writes now point there. Old https://looted.github.io/kibi/ links redirect to the new address.
- Updated dependencies [9b05bd9]
- Updated dependencies [3754059]
- Updated dependencies
  - @getkibi/plugin-sdk@0.10.0

## 5.0.0

### Patch Changes

- df6dbfd: Fixes across setup guard rails, `kb_search`, host integrations, coverage/modeling parity, and release gates ahead of 2026.11.6. Staged commit checks now read the Kibi level from the staged snapshot, shell hooks and non-interactive `kibi init --level` protect recorded Kibi levels and `required_evidence` floors consistently across all hosts, `kb_search` respects branch-store freshness, marks close governing matches as candidates, filters low-similarity meaning noise, and renders readable CLI tables, and `kibi-antigravity` / `kibi-vibe` hooks and MCP launchers work reliably in both workspace and user-global installs.

  Technical summary:
  - Setup & levels: `kibi check --staged` reads `kibi.level` from the captured staged/base Git trees and notes level changes; `kibi init --level` refuses to overwrite a different recorded level non-interactively without `--change-level` and warns instead of crashing on malformed `package.json`; `kibi check` prints unknown-level diagnostics in text and JSON, filters verification quality reviews (`coverage_depth_review`, `logical_coverage_review`) at level `remember`; `kibi doctor` reports the Kibi level and marks Git hooks not applicable outside Git; `kibi migrate` previews managed hook refreshes on schema upgrades and refreshes outdated Kibi-managed blocks in `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`; `kibi signoff` compares against merge-base on clean branches; `kibi-runtime` filters `kibi-provable-code` from `kb_skills list` at `remember`; `kibi-mcp` server instructions omit test-run prompts at `remember`; `evidence-floor` guidance asks the person instead of lowering floors; `result-budget` keeps a truncated prefix and `source` hint for oversized single fields; `kibi init` records fixed telemetry error categories on every refusal.
  - Guard rails & hosts: `kibi-agent-core` parses requirement frontmatter with `yaml` (fail-safe on malformed YAML), resolves requirements by frontmatter `id`, handles Codex `apply_patch` multi-hunk edits, guards `kb_delete`/`kb_apply_plan` and shell `kibi init --level` / file writes, bounds regex execution in read-context matching, fixes shell redirection (`2>file`), destructive command detection, and `sed`/`head`/`tail`/`grep` read parsing, and recognizes `mcp_<server>.<tool>` tool names. `kibi-antigravity` returns `allow` (never spurious `ask` or `auto_approve`) as `PreToolUse` pass-through, hardens Windows `run-node.cmd` and `hooks.json` quoting, scopes `kb-tools.ts` `workspaceRoot` injection to Kibi MCP servers, uses `0700` uid-checked temp state dirs, and adds hook-bundle drift checks in CI/publish workflows. `kibi-vibe` supports deferred MCP `roots/list` + `workspaceRoot` attach for user-scope installs, guards `bash` edits and `mcp_kibi.kb_*` / `kb_record` calls, and secures temp launcher logs/state. `kibi-cursor` delivers held rule-capture notes on any next pre-tool call. `kibi-usage` skill (`3.2.1`) documents read/search hook rows across all host mirrors.
  - Search: `kb_search` cross-checks decision corpus cards and seeds against the attached branch store (never naming un-ingested or corpus-superseded requirements as `Governing`, emitting stale metadata when corpus and store diverge), flags close top governing requirements as `ambiguous` with candidate wording (`REQ-kb-search-close-matches-candidates`), applies a `MIN_MEANING_SCORE` floor (`0.22`), restores `kb_query` title-listing `nextActions` on weak/abstained searches, fixes empty-KB notes, renders card lines and digest headers in CLI tables, places `[retired]`/`[superseded]`/`[closed]` beside card IDs while preserving prohibition clauses on truncation, excludes rationale/context sections from governing coverage, seeds folded decisions by parent card coverage, and rejects whitespace-only queries with `VALIDATION_FAILED`.
  - Modeling, coverage, bootstrap & gates: `kb_coverage` preserves caller `limit` when all rows fit within the result budget so CLI and MCP return identical `repairPlanId` and `legacyMigrationPlan.planId`; `kb_model` preserves existing requirement `title`, `status`, `text_ref` and `tags` when targeting an existing `requirementId` (fixing `kb_record(saidBy: "user")` -> `kb_model` -> `kb_upsert` on firm requirements); bootstrap skips `<!-- BEGIN/END kibi-managed -->` blocks in `AGENTS.md`; `ci-proof-reuse.ts` and `proof.yml` resolve `kibi-requirement-proof` from `derived_from` on member-reused trains and fall back to full proof if the report artifact is missing; merge-train treats newline-containing check lists (including single-entry YAML block scalars) as one check per line; `owner-findings` marks unrecorded extracted declarations as `new`; Playwright narrowing regex-escapes bound spec paths; `plugin-search-hints` and `plugin-treesitter` asset verifiers accept `-dev.` stamped prerelease versions; release docs list all post-`version-packages` refresh steps.

- Updated dependencies [4cddea5]
  - kibi-plugin-sdk@0.9.0

## 4.0.1

### Patch Changes

- A Go call through a package imported under a name a known package uses, such as `exec "golang.org/x/sys/execabs"`, `exec "github.com/acme/run"` or `"github.com/charmbracelet/log"`, is now refused instead of read as some other package's call. The code reads as `exec.Command` or `log.Fatal`, but the package is not followed, so a rule such as "never call exec.Command" is no longer proved for that file. Before, it reached `proved` while the file called the aliased `exec.Command("rm")`. A known package under another known name (`log "github.com/sirupsen/logrus"`) is still listed under its own name.
- A function of such a package used as a value is refused for calls and call arguments too, as the real `os/exec` function is: `run := exec.Command; run("rm")`, `var runner = exec.Command`, `apply(exec.Command)` and a map literal that holds it. A function value can be called later under any name, so "never call exec.Command" no longer proves while the file hands the aliased function on.
- An environment read through such a package is refused: with `os "github.com/acme/env"` (or `"example.com/unix"`), `os.Getenv("SECRET")`, `os.LookupEnv` and `os.Environ` read what that package decides, so "never read SECRET" is no longer proved for that file. Its other functions are not environment reads. A helper of any other name, such as `config.Get("SECRET")`, is not followed and reads as no environment read.

## 4.0.0

### Patch Changes

- Updated dependencies [69b636f]
  - kibi-plugin-sdk@0.8.0

## 3.2.0

### Minor Changes

- 0087d57: Kibi no longer reads `// implements REQ-...` comments in source code as traceability links. The symbol manifest (`.kb/symbols.yaml`) is now the only record of which requirements a symbol implements, so a comment can no longer pass `kibi check --staged` on its own, and a stale comment can no longer hide that the manifest links a symbol to something else. `kibi migrate` lists the comments left in your repository so you can move each link that still holds into the manifest and delete the comment.
  - `kibi check --staged` takes a changed symbol's requirement links only from the manifest. Before, a leading `implements` comment replaced the manifest links of that symbol for the staged gate. The failure message no longer suggests writing a comment.
  - The ts-morph and tree-sitter extractors no longer collect comment text. `SourceSymbolAnalysis.directiveText` in `kibi-plugin-sdk` is deprecated and ignored by every host; extractors that still send it keep validating.
  - OpenCode's risk classifier counts a code file as traced when a manifest symbol of that file has an `implements` link, not when the file contains an `implements` comment. Cursor's post-edit guidance, the bundled skills, `AGENTS.md`-style guidance and the docs no longer recommend comments.
  - `kibi migrate` adds one `review_inline_implements_comment` review action that lists each comment's file, line, the ids it names and `manifestLinked` (ids a manifest symbol of the same file already implements). It never edits source code.

  ## Migration

  This is a hard change: a commit that touches a symbol whose only requirement link was a comment now fails `kibi check --staged` with "fewer than 1 requirement link(s)".
  1. Run `kibi migrate` (or `kibi migrate --format json`) and open the `review_inline_implements_comment` action.
  2. For each listed comment whose `manifestLinked` does not cover every id it names, and whose code still implements that requirement, add the link with `kb_upsert` (CLI: `kibi upsert --input -`): the symbol's `title`, `sourceFile` and `implements -> REQ-...`.
  3. Delete the comments. They have no effect any more.

### Patch Changes

- c013208: `kibi-lang-prolog` ships the `tree-sitter-swi-prolog` 0.1.3 grammar (was 0.1.0), and the plugin's catalog pins it. A parse error from an unknown prefix or postfix operator in a `.pl` or `.plt` file now stays inside its clause, so the predicates after it are still found. Versioning packages now also moves each language pack's `packVersion` pin in the plugin catalog.

## 3.1.0

### Minor Changes

- 4187218: Rust source proofs read `#[cfg(...)]`-gated code instead of refusing the whole file. Every gated item is read as if its build compiled it, so an `excludes` or `subset_of` claim holds in every build:
  - A name that gated items bind in several ways (`#[cfg(unix)] use std::process as p;` next to `#[cfg(not(unix))] use mycrate::process as p;`) resolves to each binding, and a getter or macro that is standard in only one branch still refuses.
  - A gated binding may be left out of a build, so the binding of an outer scope (or another crate) is read too.
  - A `cfg_attr` counts as the attributes it applies: `cfg_attr(feature = "serde", derive(Debug))` reads as usual, `cfg_attr(x, tokio::main)` refuses `calls`, and one Kibi cannot split refuses every extract.
  - `#[cfg(test)]` items, and the bindings they make, are still skipped, also with a doc comment between the attribute and the item.

  Files such as tree-sitter's generated `bindings/rust/lib.rs`, whose query constants are `#[cfg(with_*_query)]`, can now be read. The kibi-usage skill (2.41.1) and the proof docs describe the new reading.

- 8a7f08d: Source proofs read PHP, C, Bash and Terraform/HCL files through `kibi-plugin-treesitter`, each exact or refused with its place.
  - **PHP**: imports, calls, environment reads, first arguments, thrown errors and property values (array keys, named arguments, property and constant defaults). Class names resolve through the namespace and `use` imports and are written with backslashes (`App\Mail\Mailer::send`); function names are lower case. An unqualified call inside a namespace is kept only after no project file that opens PHP code (`vendor` included) declares that function in the namespace. `getenv`, `$_ENV`/`$_SERVER` subscripts, `env()`, `Env::get` and `filter_input(INPUT_ENV, ...)` are environment reads; dynamic calls and classes, `eval`, `$$name`, `$GLOBALS`, Reflection and stream-wrapper includes refuse. Numbers are compared by value, `define()`, enum values and array writes are property values (a promoted constructor parameter refuses); in a merge the last literal wins, and duplicate keys, later unread operands, writes through references, `unset`, key-rebuilding functions and property hooks refuse.
  - **C** (`.c` and `.h`): imports, calls, environment reads, first arguments and designated initializer values. Macros the file defines are expanded (a function-like one only where `(` follows); conditional macros, `#`/`##`, symbol-renaming pragmas, trigraphs and `#if` blocks that add members refuse, and an `#include` refuses until Kibi finds that the header defines none of the macros the file uses, other than plain upper-case constant-like ones, no function pointer it calls and no `asm` or symbol alias. Calls through function pointers, `environ`, getter-like unknown functions, a three-parameter `main` and inline `asm` refuse. `property` reads initializers only.
  - **Bash** (`.sh`, `.bash`): imports (`source`, with the script-folder idioms resolved), calls, environment reads and first arguments. A variable the script expands but never sets is an environment read, and one it sets only on some paths refuses. `~`, `test -v` and array-index arithmetic read the environment too. Commands behind `sudo`, `env`, `timeout` and similar wrappers are read; the first arguments `xargs` and `find -exec {}` supply, runners Kibi cannot name, `eval`, `sh -c`, `trap` code, `/proc/*/environ`, alias and prompt code and commands held in variables refuse. A `$0`-relative `source` refuses while another project script sources the file.
  - **Terraform/HCL** (`.tf`, `.hcl`): literal values of an attribute or object key (`extract: property`). Strings keep their blanks and numbers are exact decimals. Values that need evaluation, computed and duplicate keys, `merge` with an unread later argument and `jsondecode`-like functions refuse, and so do a Terragrunt `include` block, any `override.tf`, `*_override.tf` or `.tofu` file in the folder, and a folder Kibi cannot list.

  Values evaluation may drop or convert are refused rather than read: HCL conditional branches, selected collections, `coalesce` arguments and typed variable defaults; PHP slots passed to functions that may take them by reference; C initializers in macros, unions and struct-field calls; Bash commands named at run time and arithmetic on values that are not certainly numbers.

  `kibi init` and `kibi doctor` now suggest the plugin and the matching pack for source proofs in these languages too, and member matching splits PHP names at `\`; for PHP, `excludes` also refuses a member that differs from an excluded item only in letter case. kibi-usage 2.42.0 describes the new languages.

### Patch Changes

- f718e79: Remove unreachable branches found while covering the multi-language proof code with unit tests. Behavior is unchanged:
  - The type-position check of the TypeScript references reader stops at the enclosing statement without a trailing fallback.
  - Source classification reads the two ambiguous extensions (`.pl`, `.h`) without a third, impossible case.
  - A symbol refresh failure no longer has a message for a coarse symbol, which is anchored to its whole file and never reported.
  - The tree-sitter reference reader's first-error search and its `System.Environment` check drop branches no input can reach.
  - `kibi-agent-core` exports `moduleFileFromUrl`, which telemetry uses to find its own module file when a bundle drops `import.meta.url`; the Claude Code, Codex and Cursor hook bundles are rebuilt with it.

- 1ab386d: Kibi now leaves generated code to its generator. `kibi doctor`, `kibi init` and `kb_plan_bootstrap` no longer ask for grammar packs because of files a tool generated, and the commit gate no longer asks for requirement links on regenerated code. A repository whose `tree-sitter init`, protobuf or bindgen output adds Rust, C++ or Python files no longer needs those packs, unless its KB actually points at one of those files. A project can also turn down a single pack with the new `kibi.declinedLanguagePacks` list in `package.json`, and the doctor line now says which languages a pack is wanted for.
  - Files marked `linguist-generated` or `linguist-vendored` in `.gitattributes`, or opening with a generator marker (`@generated`, `Code generated ... DO NOT EDIT`, `auto-generated`), count toward a pack only when a tracked KB file names them (a symbol's `sourceFile`, a proof contract's `files`). The doctor line counts the skipped files and marks a language kept only for the KB as "generated, used by the KB".
  - `kibi.declinedLanguagePacks` (validated by `kibi-plugin-sdk` as `kibi-lang-*` names) stops every pack suggestion for that language. Sync and the staged check treat its files as files no plugin reads: coordinates by text match, and a whole-file review instead of the missing-pack block. A generated file whose pack is missing gets the same review. The staged check takes the declined list from the committed configuration, so a pack declined in the same commit as a source change in its language counts from the next commit.
  - `kibi check --staged` no longer asks for requirement links on symbols of generated TypeScript or JavaScript files, and no longer warns `staged_file_ownership_missing` for generated files. A file counts as generated when the commit's base marks it: a `package.json` `kibi.generatedPaths` glob (new; `!` patterns mark a path hand-written), `linguist-generated`/`linguist-vendored` in `.gitattributes` (read from the base tree, `linguist-generated=false` respected), or a generator header in the committed version. A generated file that `.kb/symbols.yaml` names, and symbols that already carry a requirement link, stay fully checked. The output lists the exempted files.
  - When source proofs are suggested next to symbol-only languages, the line names which languages are for proofs and which for symbols only, and every pack named has its files listed.
  - The `kibi-bootstrap` skill (3.19.0) asks about each offered grammar pack and records unwanted ones in `kibi.declinedLanguagePacks`.

- e0796af: Accept kibi-plugin-sdk 0.7 as a peer dependency.
- f303b42: Source-proof readers now refuse or read correctly several forms they used to misread:
  - HCL: a negative number that is indexed or selected from (`-1[0]`, `-1.5.x`) is unresolved instead of read as the number.
  - C: environment handed to `main` through a parenthesized declarator or a function returning a function pointer is refused, and a number too large for a double (`1e400`) is refused instead of read as `Infinity`.
  - PHP: lone-surrogate escapes (`"\u{D800}"`) are refused, a blank line in a CRLF heredoc keeps its `\r`, `filter_input_array` takes its filter from the second argument, a filter definition such as `['filter' => FILTER_DEFAULT]` is no longer mistaken for a callback, and getter named arguments match case exactly.
  - Bash: `env -` is read as `env -i`, a line splice inside a word or an assignment the grammar joins with the next line is refused, `ip netns exec` is followed past `ip` options that take an argument (an option that may be either kind refuses the read), subscripts of `unset`/`declare` that run code are refused for code reads, `unset 'a[${#k}]'` reads `k` and `${!k}` refuses, and `declare a[i]+=1` reads `a`.
  - Java and C shadow filters: a second definition of a macro is checked on its own, and an angle include in a project whose files cannot be listed keeps the row.

## 3.0.0

### Major Changes

- f53950a: Source proofs now read Go, Java, C# and Rust. The `references` reader hands these files to `kibi-plugin-treesitter`, which lists what they import, call, read from the environment, pass as a first argument, throw and set as a property value, from their syntax trees and without compiling or running them. The kibi-usage skill (2.40.0) describes it.

  A new plugin capability, `kibi.reference-extractor.v1` (kibi-plugin-sdk), lets a plugin answer the `references` reader for a language Kibi does not parse itself. A provider returns the members it reads exactly and an `unresolved` row (line and text) for each construct it cannot read statically, and Kibi refuses the read with those places. `validateReferenceExtractionResult` checks results. The capability activates only in `augment` mode.

  `kibi-plugin-treesitter` provides it for Go, Java, C# and Rust, in the same bounded workers as symbol extraction. Members are written as the code names them: Go import paths, Java imports (`java.util.*`), C# `using` targets and Rust `use` paths expanded from their groups for `imports`; `os.Getenv`, `System.out.println` (and the method reference `System.out::println`), `Console.WriteLine` and `std::env::var` for `calls`, with `*.name` for a method on an expression Kibi cannot name; `os.Getenv`, `os.LookupEnv`, `System.getenv`, `Environment.GetEnvironmentVariable`, `env::var`, `env::var_os`, `env!` and `option_env!` for `env`; Go panics and Java and C# `throw new X()` for `thrown`; Go keyed literals and C# object, indexer and collection initializers for `property`. Names a file gives itself are followed: Go import aliases, Java single static imports, C# `using static` and `using X = ...` aliases and Rust `use` bindings (`use std::env::var as getvar`) read as the canonical name, and fully qualified forms (`java.lang.System.getenv`, `System.Environment.GetEnvironmentVariable`, `std::env::var`) match too: calls on `java.lang` and C# `System` types are listed under both spellings. C# `imports` also holds the project's `global using` lines, `<Using Include>` items and the usings `ImplicitUsings` adds, and `global::` prefixes are dropped. A function or method used as a value (`logf := logrus.Error`, a C# method group, a Rust path passed on) is listed in `calls`. A Go identifier that shadows a package the file does not import, and a Rust path whose root the file does not bind (a local `mod env`), are not taken for that package. A name computed at run time, the whole environment (including `os.ExpandEnv` and `Environment.ExpandEnvironmentVariables`), an environment getter handed on as a value (`g := os.Getenv`, `System::getenv`), a dot, static-wildcard or glob import that could bring a getter or call into scope, a call with no static name (`fs[0]()`, `<T as Tr>::m()`), reflection (also by fully qualified name, `Activator.CreateInstance` and Go `plugin`) and C# `dynamic` anywhere (for `calls` and `env` alike), a C# `#if` block, a Rust `#[cfg(...)]` item other than `#[cfg(test)]` (whose items are skipped), for Rust `calls` and `thrown` any macro invocation, attribute macro or derive outside the standard library, for Rust `env` a macro whose arguments mention a getter, and for `string_args` a macro whose arguments mention the callee fail the read with their place.

  Proofs use a reference extractor only when its installed files match the release-qualified closure Kibi ships, the same check impact review applies, so an unqualified or modified provider is never imported. Without an active provider the read is refused with what to install. `kibi init`, `kibi doctor` and `kb_plan_bootstrap` suggest `kibi-plugin-treesitter` for symbols when sources in any of its languages are tracked, and for proofs when Go, Java, C# or Rust sources are tracked and it is not active for them, with the exact `kibi.plugins` entry to add; a project without a `package.json` creates one that only holds Kibi's plugin list and gitignores `node_modules/`. `kb_plan_bootstrap`'s source glob now also covers `.pyi`, `.cxx`, `.hh`, `.hxx`, `.cs`, `.sh`, `.bash`, `.tf` and `.hcl`.

  `kibi-plugin-treesitter` 3.0 ships no grammars. Each grammar moved, unchanged, into its own data-only package, so a project downloads only the languages it uses and every language is installed the same way: `kibi-lang-python`, `kibi-lang-go`, `kibi-lang-rust`, `kibi-lang-java`, `kibi-lang-csharp`, `kibi-lang-php`, `kibi-lang-c`, `kibi-lang-cpp`, `kibi-lang-bash`, `kibi-lang-ruby`, `kibi-lang-hcl` (Terraform and HCL) and `kibi-lang-prolog` (SWI-Prolog), all at 1.0.0. JavaScript and TypeScript need no pack, since Kibi parses them itself. A pack holds the grammar WebAssembly and its license, with no code or install scripts. The plugin pins each pack's exact version and each grammar file's SHA-256 in `catalog.json` and lists the packs as optional peer dependencies in their major (`^1.0.0`); a worker checks the bytes before loading them. A file whose pack is missing (`TREESITTER_LANGUAGE_PACK_MISSING`) or another version (`TREESITTER_LANGUAGE_PACK_VERSION`) is now `unsupported` with the install line, and a modified grammar file is `failed` (`TREESITTER_LANGUAGE_PACK_MISMATCH`), for symbols and for references; neither is skipped. Packs resolve where Node finds them from the plugin (npm, pnpm and Bun; not Yarn Plug'n'Play). `kibi doctor` and `kibi init` name the packs the tracked sources need, and `kb_plan_bootstrap`'s plugin offer lists them in `alsoInstall`. `kibi doctor` also names an installed pack whose grammar does not match the pinned hash. While a pack is missing or another version, `kibi sync` warns once per file with the install line, and the staged check blocks a change to that file instead of asking for a whole-file review, so a missing install never disarms the gate.

  Symbol signatures that told overloads apart wrongly are fixed: C++ `f(int&&)` no longer reads as `f(int&)`, a C/C++ variadic `...` and parenthesized declarators (`int (*p)`) are kept, C# `ref`, `out` and `in` parameters and `params` methods get their own signature, Java comments inside a parameter list no longer drop it, and a C++ function declarator inside a parameter or template parameter list is not reported as a symbol. Symbols whose locator changes this way need their `symbols.yaml` entry updated once.

  A file the grammar reads only partly (a C `#include`, a Rust macro, a nested HCL block) no longer stops `kibi sync --refresh-symbol-coordinates` for the whole repository: symbols declared outside its uncovered ranges keep their coordinates, the others get none, and one warning per file names the lines and diagnostics. The staged check validates the same symbols and asks for a review only where a change touches an uncovered range. A file the analyzer cannot read as a whole (a syntax error, which the grammars also report for some valid code such as an `#ifdef` inside an `if`, a timeout or a changed grammar) gives only its own symbols no coordinates and is listed as a failed refresh; the rest of the repository still refreshes. Local gaps past the 64-diagnostic cap are summarized as one range instead of a whole-file limit, so large Terraform files keep their symbols. Kibi's own `.kb/` files are never analyzed as project source, so they no longer ask for kibi-lang-prolog, and a `.pl` file alone (often Perl) no longer counts as Prolog for the pack suggestion.

  The `references` readers refuse more constructs they cannot read exactly, so a claim such as "never calls X" or "reads no environment variable" can no longer pass on code that does. Go resolves a local `os` (parameter, block, `range`, type switch) and a non-standard package imported as `os` by scope, refuses cgo, `//go:linkname` and `.Environ()` for `env`, and lists a method on a receiver that visibly comes from package p also as `p.M`. Java follows receivers by declared type, cast and `new`, reads imports with comments, does not take `import other.System` or a `System` class declared in the file for `java.lang.System`, and refuses `getenv`, `exit`, `halt`, `exec`, `load` and `loadLibrary` on a receiver of unknown type. C# files a bare call under a type only when the file declares it or one known `using static` type has it, and refuses other bare calls and getters it cannot place; `@` verbatim identifiers are read without the `@`. Rust resolves paths through `use`, `mod` and `extern crate` in scope (`use Command as C`, `self::`, `extern crate std as s`) and refuses `env`, `imports` and `string_args` on macros outside the standard library and common formatting macros, `include!`, a nested `env!` and attributes configured with `env`. Kibi's Python reader follows import aliases for `env` and `calls`, reads `os.environ.setdefault`, `pop` and `in`, lists `from urllib import request` as `urllib.request` too, and refuses the whole environment handed on or copied, `getattr` on an imported module, `exec`, `eval`, `__import__`, `importlib.import_module`, `sys.modules` and star imports. Kibi's Prolog reader no longer fails on `meta_predicate` declarations, reads `apply/2` and literal `assertz` clauses, refuses `term_expansion` and `goal_expansion` in the files and in project files they load, refuses an `include` of a file outside `files`, and fails instead of silently dropping a loaded file it cannot read.

  A `references` claim is decided only where it holds. Reference members are matched by name segment (`.`, `/`, `::`), so `excludes` fails on a member under an excluded item (`java.sql` excludes `java.sql.Connection`, `github.com/labstack/echo/v4` excludes `.../echo/v4/middleware`), on the prefix of an item ending in `*` (`java.sql.*`, `os.*`), and, with the member, the item and the files named, on a member that may be the item: a wildcard import, a shorter name (`File.delete`) or a call on a receiver Kibi cannot name (`*.delete` may be `java.io.File.delete`). `includes` and `subset_of` count only members that certainly are an item, so `*.m` never satisfies `X.m` and `os` does not allow `os/exec`. A source proof is rejected when a symbol the test covers or that implements the claim's requirement lies in a file the read does not cover, and the refusal for files the reader cannot read no longer advises dropping them from `files`: it says the claim cannot be decided for them. An `eq`, `subset_of` or `excludes` claim read with `string_args` on an environment getter (`os.Getenv`, `env::var_os`, `System.getenv`, `getenv/2`, ...) is refused with a pointer to `extract: env`.

  Failures that looked like success are now reported. `kibi doctor` fails when a plugin `package.json#kibi.plugins` declares is not installed, and when the installed `kibi-plugin-treesitter` is not the release-qualified build this Kibi pins (such as an older build published under the same version), naming the fix. `kibi sync --refresh-symbol-coordinates` refuses, keeping the stored coordinates, instead of dropping them and reporting success. A symbol Kibi cannot place in its existing source file is reported by `kibi check` (advisory `symbol-coordinates-missing`, a warning) and by `kb_upsert`. `kibi prove` counts a test whose certificate or claim binding was rejected as `refused`, not `passed` (a `refused` field in its summary), and says when a derived binding cannot prove the claim because the receipt is not end to end; `kibi proof explain` and signoff list each claim's bindings and rejections whatever the requirement's proof status, and say why a derived claim is not yet proved.

  C and C++ headers are read as the compiler reads them: an include guard (`#ifndef G` / `#define G` ... `#endif`), the `#ifdef __cplusplus` / `extern "C" {` linkage guard and an `#if 0` block are blanked before parsing, keeping every line and column, so guarded headers keep their symbol coordinates and a header edit no longer blocks the commit. Terraform nested blocks (`validation`, `lifecycle`, `dynamic`, `ingress`) belong to the block that holds them and are no longer analysis gaps, and `moved`, `import`, `removed` and `check` blocks are neither symbols nor gaps. Past the 64-diagnostic cap, local gaps are merged into the fewest ranges that fit, closing first the gaps between them that hold no symbol start, so declarations between gap groups keep their coordinates instead of one range covering the rest of the file.

  ## Migration
  - Install the grammar packs for the languages you analyze next to the plugin, for example `npm install --save-dev kibi-plugin-treesitter@3 kibi-lang-python kibi-lang-go`. Python and SWI-Prolog need their packs too (`kibi-lang-python`, `kibi-lang-prolog`); until they are installed, symbol extraction for those files is unsupported, while Kibi's own Python and Prolog source-proof readers keep working. `kibi doctor` prints the exact line for the tracked sources. Until the packs are installed, those files are reported as unsupported instead of analyzed.
  - Re-check `excludes` reference claims written against a parent name or with a trailing `*`: they now fail on members under it, and claims over files with `*.m` calls or short names that may be an excluded item are refused. A proof whose test covers, or whose requirement is implemented by, a symbol outside `files` is rejected until those files are read. Rewrite environment claims read with `string_args` on a getter to `extract: env`. Scripts that read `kibi prove`'s `passed` count now see refused tests under `refused`.
  - To prove references in Go, Java, C# or Rust, also add `"kibi.reference-extractor.v1": { "mode": "augment" }` to the `kibi-plugin-treesitter` entry of `package.json#kibi.plugins`.

### Patch Changes

- Rust `calls` no longer refuses a file for every macro: the calls in a standard or known crate macro's arguments are read (`println!("{}", f())` lists `f`). A project macro, also nested in a standard one, still refuses, and every macro still refuses `thrown`.

- The README lists the titles that place a symbol, including Terraform addresses (`aws_s3_bucket.this`, `var.region`, `local.name`).

- Close more false proofs. Rust: a C environment getter (`libc::getenv`, `environ`) fails the read, and a C exit (`libc::exit`, `abort`) is also listed as `std::process::exit`. C#: Unicode escapes in identifiers (`\u0045nvironment.Exit`) are decoded, and a `ProcessStartInfo` environment read fails the read. Go: a call to a name the file does not declare is marked so the host can check the package's other files for a function value of that name.

- 048d1c9: Close false proofs found by testing the language packs before release:
  - A references claim whose subject key or claim text names a project file (also with a repository prefix, another letter case, no extension, or spaces) is rejected unless that file is among the files read, so a claim about one file cannot be decided on another.
  - `excludes` now fails on a longer name ending in the excluded item at a segment boundary (`checkNotNull` excludes `Preconditions.checkNotNull`).
  - Rust raw identifiers (`std::r#env::var`) are read as their plain names.
  - C# method groups handed on as values (`Environment.Exit` in a switch arm, `??`, `yield return`, a lambda body, `!`) count as calls, as does a method group on any receiver (`Process.GetCurrentProcess().Kill`); an `Environment` that is not provably `System.Environment` (pattern or `out` variable, type parameter, primary-constructor parameter, alias, a project type) refuses or is read as what it binds.
  - Go: env reads through a helper or variable in another file of the package, or in another package of the project, refuse; a package imported under a well-known name (`logrus`, `exec`) is listed by its import path.
  - Java: a `System` class of the same package in another source root refuses `System` reads.
  - Python: references through a module's private name (`from tempfile import _os`), reflection on a module (`getattr`, `vars`, a module assigned to a name) and ctypes or cffi refuse; `posix.X` and `nt.X` are read as `os.X`.
  - SWI-Prolog: goals in `'~@'` message lines and in grammar bodies passed to `phrase`/`call_dcg` are read; an aliased include resolves only through the `file_search_path` declarations read, never by path suffix, and include refusals name the file to add to `files:` only when it is the exact resolution.
  - The Cursor hook runner is a self-contained bundle, so a copied or GitHub-installed plugin no longer fails with `ERR_MODULE_NOT_FOUND`.
  - Plugins accept kibi-plugin-sdk 0.6 as a peer.

## 2.1.0

### Minor Changes

- cd5b519: Kibi now understands SWI-Prolog source. With `kibi-plugin-treesitter` installed, each predicate is one symbol named `name/arity` (`name//arity` for DCG rules), spanning its PlDoc block through its last clause, so a symbol in `.kb/symbols.yaml` can point at a single predicate and staged impact names the predicate whose clauses changed instead of the whole file. Clauses for another module (`lists:append(...)`) are qualified with that module. plunit tests are symbols too: a `begin_tests(Unit)` block is a `Unit` symbol and each `test(Name)` inside it is `Unit:Name`. The grammar is `tree-sitter-swi-prolog` 0.1.0 (MIT), pinned and shipped as WASM like the other grammars.

  `.plt` files are classified as Prolog test source. A `.pl` file without a language hint or shebang is no longer always left ambiguous between Perl and Prolog: Kibi reads its first 64 KiB and picks Prolog when the leading lines look like Prolog (`:-` directives, clauses, DCG rules) and not Perl, or Perl when they look like Perl (`use strict`, `package`, `sub`, `my $x`) and not Prolog. A file that matches both or neither stays ambiguous. Perl remains file-level.

  Bootstrap discovery (`kibi plan-bootstrap`, `kb_plan_bootstrap`) now scans `.pl` and `.plt` files. A `:- module(Name, Exports)` directive becomes source-module evidence that lists the module's exported predicates, and `.plt` files count as plunit test topology.

  `kibi check` no longer fails with "get_dict/3: Type error" when a requirement's `origin.ref` quotes a URL. Origin values containing `/` were cut at their last slash, so such a requirement also lost its `approved_by` and `kind`, which changed its evidence level.

## 2.0.2

### Patch Changes

- 1fea8f6: Fixes from running the formal-proof lane on two test projects.

  **Migration note:** a type-shape symbol (interface, type alias, enum) covered by a unit test now counts as covered only while that unit test has a current passing receipt; an authored `status: passing` is no longer enough. After upgrading, give those unit tests a `proof_contract` and run `kibi prove --stale`. Until then coverage lists the symbols in `uncoveredSymbols` with `structural_unit_receipt_not_current`.
  - `kibi migrate` pins a `tested` floor only where the proof ladder would accept it (newest receipt, every gap), so a migrated project no longer starts with dozens of `evidence-floor` violations.
  - `kibi check` prints the evidence-floor suggestion in text output without `--fix`, and the suggestion names the failing receipts, uncovered symbols and missing coordinates.
  - `kibi coverage --status` judges receipts with the same per-contract binding as the unfiltered report.
  - Certificate domains: `domain_source.export` names the export when it differs from the symbol title; TypeScript domains load through bun, the workspace's tsx, or node with a resolve hook for extensionless and `.js` imports; imports of compiled output map back to sources through `tsconfig.json`; Python domains (`Enum`, `dict`, list, tuple, set) load with `python3`.
  - An exported constant matched by name is judged as a narrow symbol by the upsert granularity check, as the staged gate and `kibi check` already did.
  - `kibi prove` no longer prints a raw `git show` error for a newly added test document, attributes a valid all-pass test report per test, and stops the producer's whole process group on Ctrl-C.
  - New `kibi prove --stale` reruns only tests without a current passing receipt.
  - New `success_policy: own_results_first_attempt` judges each obligation by its own native-case result when a run failed only in execution, so one unrelated failing Playwright case no longer fails every receipt of the suite. The Playwright reporter now marks global errors (`setup`), global timeouts (`timed_out`) and interruptions as run-level failures, which still refuse every obligation.
  - `kibi prove` prints each integration it starts and ingests on stderr, records ingested integrations in `.kb/proof/runs/prove-progress.json`, and `kibi prove --resume` skips integrations an interrupted run already ingested at the same snapshot.
  - With `--test`, `--requirement` or `--stale`, a direct `playwright test` integration runs only the selected tests' `proof_bindings[].source_file` spec files; every producer receives them as `KIBI_PROOF_SOURCE_FILES`.
  - New `kibi proof run-steps` runs `proof/steps.json` as a `command` integration and writes the per-test report.
  - Receipt binding ignores a test document's `links`, so adding a link no longer stales its receipts; receipts bound the earlier way stay current.
  - The tree-sitter analyzer keeps a file with more than 64 decorated declarations decorator-only (the last diagnostic summarizes the rest), so `kibi sync --refresh-symbol-coordinates` no longer aborts on it.
  - `kibi sync --refresh-symbol-coordinates` counts refreshed symbols against the stored coordinate artifact.
  - New `coarse_anchor_only_review` diagnostic for requirements implemented only by whole-file anchors.
  - `kibi proof inspect` detects `node --test` and `bun test` in root and workspace scripts.
  - `kibi doctor` warns instead of failing when an augment-mode plugin's secret is missing, and the merge-driver setup names the project's package manager.
  - `kibi coverage` text output groups traceability and proof counts.
  - Claim texts that differ only in whitespace or trailing punctuation match.
  - `pack:all -- --dev-version` stamps local packs `<version>-dev.<sha>`.

## 2.0.1

### Patch Changes

- 63e0e1f: The Claude and Codex plugin packages now ship their own license and security policy files, so the terms and the vulnerability reporting route travel with the installed plugin. The tree-sitter analyzer also words one PHP diagnostic without a literal call-syntax example.

  Adds `LICENSE` and `SECURITY.md` to both plugin packages' `files`, rewords the PHP `eval` diagnostic message in the analysis worker, and refreshes the integrity manifest and release approval hashes for the rebuilt worker.

## 2.0.0

### Patch Changes

- Updated dependencies [ee91b85]
  - kibi-plugin-sdk@0.5.0

## 1.0.1

### Patch Changes

- 2a2b2db: Every Kibi package page on npm now has a README that says what the package is for and how to install it, and links to the documentation site. Package metadata now points npm's "Homepage" link at the documentation site, its "Repository" link at the package's own folder on GitHub, and adds an "Issues" link.

  Adds READMEs to `kibi-cli`, `kibi-mcp`, `kibi-core`, `kibi-runtime`, `kibi-agent-core`, `kibi-codex`, `kibi-plugin-builtin` and `kibi-plugin-sdk`. Sets `homepage` to https://looted.github.io/kibi/, adds `repository.directory` and `bugs` to every package, and refreshes the `kibi-plugin-treesitter` integrity manifest and source-analyzer approval for its changed `package.json`.

## 1.0.0

### Patch Changes

- Updated dependencies [db5376c]
- Updated dependencies [8622782]
  - kibi-plugin-sdk@0.4.0

## 0.2.1

### Patch Changes

- Opt-in performance observations now make it easier to understand staged checks without changing their results. When explicitly enabled, Kibi reports bounded parser phase timings and distinguishes real Prolog query round trips from cache hits, while keeping goals, source text, and paths out of the timing records.
  - Add private, bounded, best-effort Prolog timing trace events and opt-in Tree-sitter worker phase observations.
  - Keep timing observations outside public result schemas and add regressions for result equality, cache labeling, and failure preservation.

## 0.2.0

### Minor Changes

- Kibi now extracts structured symbols across a broader set of common programming and configuration languages, while keeping parser assets available offline in the installed package. JavaScript and TypeScript extraction also handles script files and more declaration forms consistently. The runtime package receives the matching capability updates so installed Kibi uses the same analyzers as development builds.
  - Expand Tree-sitter language and declaration coverage with pinned grammar assets, queries, licenses, and integrity metadata.
  - Improve built-in JavaScript and TypeScript script analysis and source analyzer selection.
  - Update CLI and runtime package wiring for the expanded analyzer catalog.

## 0.1.2

### Patch Changes

- Search remains usable when test histories contain many proof receipts, and Node applications can start a parser from an evaluated module entrypoint. Full search results still include the selected entities' complete receipt histories, while summary results avoid serializing histories that ranking does not need. Parser workers retain their existing resource limits and never execute the analyzed program.
  - Project indexed search candidates before transport and hydrate only selected full entities; preserve ranking, facets, and explicit transport failures.
  - Start parser file workers without inheriting evaluation-only Node flags; verify the actual public subprocess path.

## 0.1.1

### Patch Changes

- Projects can opt into offline Python, Go and Rust symbol analysis while retaining the existing JavaScript and TypeScript workflow. Staged checks use captured source and knowledge from the same Git snapshot, so unstaged files cannot supply missing ownership evidence. Incomplete parsing and provider failures remain explicit instead of appearing as successful empty results.
  - Add the asynchronous symbol extractor v2 contract and source-bound validation.
  - Qualify an optional Tree-sitter package with pinned WASM grammars, queries, runtime assets and license provenance.
  - Analyze immutable Git versions and verify approved source analyzers before importing maintenance plugins.

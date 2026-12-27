# Multilingual source analysis

Status: implemented for the qualified catalog; later stages in the sequence below remain delivery requirements.

## Decision

Extend the existing capability registry and `SourceAnalysisService` with the additive `kibi.symbol-extractor.v2` contract. Keep the synchronous v1 API and ts-morph implementation available. V2 analyses supplied snapshot bytes asynchronously and distinguishes `ok`, `partial`, `unsupported`, and `failed`. A configured provider failure remains a failure; an empty successful declaration list is valid. Shadow providers cannot change the canonical result.

Positions use one-based lines, zero-based UTF-16 columns and exclusive ends. CRLF is not rewritten. Host validation checks ranges against the supplied content and assigns provider/input provenance. Qualified names and container names are locators, not authored KB identities. An ambiguous locator cannot transfer ownership or proof.

A symbol's range runs from its first line to its last. A declaration made of several clauses, between which others may stand (a Prolog predicate, an Elixir function), may also carry `clauses`: the lines of each, sorted, not overlapping, inside the range and at most 10,000. A changed line is judged by the declarations whose clauses hold it, a line between clauses by whichever declaration's range holds it, and in either case a declaration nested inside another owns its lines alone. Removed lines are judged by the clauses before the change. A symbol without `clauses`, from any provider, is judged by its range.

Git inventory precedes language analysis. Capture the index once with `git write-tree`, read both versions from immutable Git objects, and reject a changed index or HEAD before reporting a staged result. Knowledge must come from the same tree as source, including requirements, symbol manifests and relationship shards. Neither a working-tree manifest nor a previously compiled branch database can repair an invalid staged snapshot. An unborn branch uses an empty tree. Explicit commit diffs use the same inventory representation.

The official Tree-sitter plugin supplies a small qualified catalog, starting with Python and Go and then Rust. Installation supplies the runtime, WASM grammars, queries and license material; analysis does not download artifacts or run consumer toolchains. Grammar availability alone does not mean qualified symbol support. A worker provides bounded execution and failure containment, not a sandbox for arbitrary JavaScript.

Explicit `sync --refresh-symbol-coordinates` can refresh unique, already authored Python declarations when the host-validated Tree-sitter result is partial only because of decorator expansion. The command prints a partial-analysis warning and preserves diagnostics and uncovered ranges. It does not invent decorator-created declarations or mark analysis complete. Default enrichment and the generated-manifest gate remain strict in this delivery; policy-bound migration is a separate stage. Syntax, integrity, timeout and other incomplete-analysis failures remain errors.

Maintenance may only use builtin providers and explicitly activated, host-approved source analyzers whose package contents were verified before importing code. Ontology and semantic-classifier activation does not authorize running those capabilities during a check. Package names and `network: false` declarations alone are not a trust boundary.

## Delivery sequence

1. Additive SDK contract, builtin adapter, host validation, exact Git inventory and regression tests.
2. Qualified offline Python/Go plugin, staged/sync integration and packed-consumer tests.
3. Rust through the same catalog and conformance suite.
4. Java, C#, PHP, C, C++, Bash, Ruby and HCL structure, each after artifact and license qualification. SQL, HTML/CSS, JSON/YAML remain explicitly classified at file level unless separately qualified. Bash is not a guarantee for every shell dialect.
5. Explicit impact-policy migration, content-bound review evidence, anonymous controlled consumer and aggregate PR-diff CI using trusted policy.
6. Bounded LSP comparison on two servers; an opt-in adapter only if the measured benefit warrants it. Distribution, isolation and performance qualification.

The first delivery does not silently change every advisory file-level warning to a blocking error. Technical freshness, impact review and executable proof are separate checks. File-level review never substitutes for executable-symbol proof. No release publication, merge or branch-protection change is part of this work.

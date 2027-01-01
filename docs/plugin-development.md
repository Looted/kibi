# Developing Kibi capability plugins

Kibi capability plugins extend these host-owned seams without taking over
validation, Prolog, mutation, or proof:

1. `kibi.semantic-classifier.v1` — lane / ambiguity classification over host
   propositions
2. `kibi.ontology-pack.v1` — predicate schemas and match candidates
3. `kibi.symbol-extractor.v1` — synchronous legacy symbol analysis
4. `kibi.symbol-extractor.v2` — asynchronous analysis with explicit completeness
5. `kibi.vocabulary-alignment.v1` — modeling-time vocabulary convergence:
   `rankSubjects` (reuse an existing subject or declare `new_subject`) and
   `compareClaims` (possible-duplicate candidates for review)
6. `kibi.property-alignment.v1` — modeling-time property-key alignment on an
   already-resolved subject (`rankProperties`), bounded by candidate-set
   containment and physical-dimension compatibility
7. `kibi.check-policy.v1` — data-only `kb_check` policy: ownership and
   pattern-marker rules evaluated by Kibi (see [Check policy](#check-policy))
8. `kibi.reference-extractor.v1` — what a source file references (imports,
   calls, environment variables, first arguments, thrown errors, property
   values), read without running it, for `source` proofs over languages Kibi
   does not read itself (see [Reference extractor](#reference-extractor))
9. `kibi.schema-objects.v1` — the objects a schema's migrations leave behind
   (see [Schema objects](#schema-objects))

Every capability is optional for third-party plugins: a plugin declares only
the capabilities it provides, and plugins written before a capability existed
keep validating and loading unchanged. The builtin plugin provides all six
(its check policy is empty).

This is distinct from **host plugins** such as `@getkibi/cursor`, `@getkibi/opencode`,
`@getkibi/codex`, `kibi-zcode`, and `kibi-claude`, which adapt an IDE or agent host to Kibi's
operation surface. Capability plugins never register MCP tools or Git hooks.

## Automatic builtin

`@getkibi/plugin-builtin` ships with the standard CLI distribution and is always
registered. It is **not** listed in `package.json` `kibi.plugins`. With no
`kibi.plugins` config, only the builtin pack runs.

## Named export

Activated packages must export a single named `kibiPlugin` binding that
passes `validateKibiPlugin` / `defineKibiPlugin` from `@getkibi/plugin-sdk`.
A `default` export alone is not accepted by the host loader.

```ts
import { KIBI_PLUGIN_API_VERSION, defineKibiPlugin } from "@getkibi/plugin-sdk";

export const kibiPlugin = defineKibiPlugin({
  apiVersion: KIBI_PLUGIN_API_VERSION,
  id: "example-ontology",
  version: "0.1.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: {
    ontologyPack: {
      id: "example-ontology.pack",
      schemas: () => [],
      match: () => [],
    },
  },
});
```

Third-party plugins need only `@getkibi/plugin-sdk` (declared in `peerDependencies`, with a matching `devDependencies` entry for local builds, so the host's installed SDK is shared rather than nested). They must not depend on
`@getkibi/cli` or `@getkibi/mcp` internals.

## Activation

Declare the package as a project dependency and activate capabilities under
`package.json`:

```json
{
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-jev",
        "capabilities": {
          "kibi.semantic-classifier.v1": { "mode": "augment" }
        }
      }
    ]
  }
}
```

Rules:

- Bare package names only (no paths, URLs, or aliases)
- Package must appear in `dependencies`, `devDependencies`, or
  `optionalDependencies`
- Resolution follows the project's package manager (npm, pnpm symlink, Yarn PnP)
- `NODE_PATH`, global installs, and ambient ancestor packages are rejected

## Configuration surface

`package.json#kibi.plugins` is the canonical activation and mode surface. Each entry names a bare package and the capabilities it may provide, with `augment`, `replace`, or `shadow`. That manifest is small, declarative, and validated before any plugin module is imported. Provider secrets stay in the environment, outside repository configuration.

The manifest does not include `kibi.config.ts`, generic plugin options, plugin factories, or executable config.

`kibi doctor` prints the parsed plugin rows (package, capability, mode, declared dependency) without importing the plugin package. First-party Jev secret and model diagnostics are known statically. Generic plugins do not get secret introspection. A configured package that is not listed in `dependencies`, `devDependencies`, or `optionalDependencies` fails that check. Add the package to one of those fields, or remove the `kibi.plugins` entry. Editing `package.json` remains the way to enable or disable a plugin.

## Modes

Per capability, at most one `replace` is allowed. `augment` providers run in
package activation order with capability-specific builtin positioning.
`shadow` providers never affect canonical results; they may contribute
comparison metadata only.

| Capability | Builtin position | Notes |
| --- | --- | --- |
| Semantic classifier | First for `augment`; fallback for `replace` failure | External classifiers run only from the semantic advisor (`kb_model` mode `analyze`, CLI `semantic-advisor`) and `kb_compile_intent`. Valid empty `decisions[]` under `replace` is abstention (conservative `none`), not builtin fill. |
| Ontology pack | Catalog starts with builtin for `augment` | `replace` excludes the builtin provider catalog. Valid empty `match()` is abstention (no builtin consult). Allowed wherever Kibi already matches ontology |
| Symbol extractor v1 | Builtin first for supported files under `augment` | Legacy replacement and fallback behavior |
| Symbol extractor v2 | Builtin first for supported files under `augment` | First claiming provider owns the result; partial, failed, or unsupported output never becomes a successful fallback |
| Search hints | None from the builtin; the bundled `@getkibi/plugin-search-hints` is the default `replace` provider unless the project configures a provider or declines it | `replace` or `shadow` only; `augment` is rejected. Runs only from `kb_search`, and only when the intent answer abstained or its top score is below 0.44. A provider may name only the entities it was given, at most 20, scored in [0, 1] in score then id order; a failing, late (3 s first call, 0.5 s after) or invalid answer gives no hints and a diagnostic. Hints never change results, the answer layer or abstention |
| Search rerank | None from the builtin; the bundled `@getkibi/plugin-search-rerank` is the default `replace` provider unless the project configures a provider or declines it | `replace` only. Runs only from `kb_search`, after a meaning ranking was fused. An order must name every candidate once, so a provider cannot add or drop a card, and may move only the leading ten (or the `limit` the capability declares, up to 30); the order of a `kept` answer is ignored; an unavailable, failing, late (10 s) or invalid answer leaves the order as ranked |
| Vocabulary alignment | Builtin always runs first; fallback for `replace` failure | External providers run only from requirement modeling (`kb_model` mode `requirement`, CLI `model-requirement`). `augment` refines only clauses the builtin left as `new_subject` and pairs it did not judge duplicates (it can add candidates, never remove them). A provider may only choose among the builtin-ranked candidates or `new_subject`; any other answer is rejected and falls back to builtin with `fallbackUsed`. Results are advice in the modeling plan, never check outcomes |
| Property alignment | Builtin always runs first (exact normalized key match); fallback for `replace` failure | External providers run only from requirement modeling (`kb_model` mode `requirement`, CLI `model-requirement`). `augment` refines only clauses the builtin left as `new_property`. A provider may only choose among the supplied existing property candidates on the resolved subject or `new_property`, and the host rejects any cross-dimension merge (e.g. `seconds` vs `bytes`) with `fallbackUsed`. Results are modeling advice, never check outcomes |

Sync maintenance paths (`sync`, `check`, `kb_upsert`, `status`, proof, and
related) keep deterministic builtin analysis for every capability and must
never invoke external semantic classifiers, ontology packs, symbol extractors,
or vocabulary-alignment providers. `kb_check` in particular never imports
plugin code: `domain-redundancy`, `subject-key-identity`, and the other Prolog
checks remain the pass/fail authority, and an activated check policy is read
as JSON data and evaluated by Kibi's own `policy-ownership` and
`policy-markers` rules. Async advisor / compile-intent / staged-symbol paths compose the
registry (replace / augment / shadow); replace mode strips or overrides any
sync-path builtin suggestions before results are returned.

Maintenance source analysis uses the builtin extractor and explicitly activated,
host-approved v2 source analyzers. Before importing an external source entrypoint,
the host verifies its release-qualified package, runtime dependency and asset
hashes. An unknown version, modified asset, missing dependency or escaping symlink
fails analysis. Other plugin capabilities are not imported by this path.
Semantic classification and ontology activation do not authorize their execution
during maintenance.

For staged checks, activation is read from captured Git trees. A commit changing
source retains baseline source analyzers, so disabling a plugin in the same commit
cannot bypass analysis. A configuration-only uninstall is permitted. Installed
package files still have to match the host approval.

## Source analysis v2

An extractor exports `symbolExtractorV2` with `supports({ path, language })` and
an asynchronous `analyze({ path, content, timeoutMs })`. The input is supplied
snapshot text; providers must not substitute working-tree contents. The host owns
the analysis deadline: `timeoutMs` is the budget it grants, set slightly below its
own deadline, so a provider should return a `failed` result with its own timeout
diagnostic before the budget elapses. The host abandons calls that outlive its
deadline. Results carry
`contractVersion: "kibi.symbol-extractor.v2"` and one status:

| Status | Meaning |
| --- | --- |
| `ok` | Complete supported analysis; zero declarations is valid. |
| `partial` | Some declarations were recovered; diagnostics and uncovered ranges explain uncertainty. |
| `unsupported` | The provider cannot analyze this input; no symbol evidence is returned. |
| `failed` | Operational or validation failure; no successful symbol evidence is returned. |

Only after-side gaps the author can act on block a change. The committed (before)
side is informational. On the staged side, `failed` and non-local diagnostics
(syntax, parse, timeout, integrity) always block, because a removed brace can
surface far from the edited lines. A local limitation, such as a Rust macro or a
Python decorator, matters only when its uncovered range overlaps a changed line.

A symbol written in several clauses, such as a Prolog predicate or an Elixir
function, may carry `clauses`: the `startLine` and `endLine` of each. They are
sorted, do not overlap and lie inside the symbol's span, and a symbol carries at
most 10,000. A provider omits the field for a symbol written in one piece, and
above the limit. With it, a changed line is judged by the declarations whose
clauses hold it; without it, by the symbol's span.

Positions are one-based lines and zero-based UTF-16 columns, with exclusive ends.
The host validates bounds against original content, including CRLF and non-BMP
characters. Qualified names and signatures are declaration locators; authored KB
IDs remain the authority for identity, ownership and proof. An ambiguous locator
cannot transfer an existing ID.

`@getkibi/plugin-treesitter` is optional. Every language's grammar is a data-only
`@getkibi/lang-*` pack (`@getkibi/lang-python`, `@getkibi/lang-go`, `@getkibi/lang-rust`,
`@getkibi/lang-java`, `@getkibi/lang-csharp`, `@getkibi/lang-php`, `@getkibi/lang-c`,
`@getkibi/lang-cpp`, `@getkibi/lang-bash`, `@getkibi/lang-ruby`, `@getkibi/lang-gdscript`, `@getkibi/lang-kotlin`,
`@getkibi/lang-swift`, `@getkibi/lang-dart`, `@getkibi/lang-lua`,
`@getkibi/lang-scala`, `@getkibi/lang-elixir`, `@getkibi/lang-powershell`,
`@getkibi/lang-zig`, `@getkibi/lang-objc`, `@getkibi/lang-objcpp`, `@getkibi/lang-hcl`,
`@getkibi/lang-prolog`) installed next to it. The plugin pins each
pack's version and grammar SHA-256 in its catalog and checks the bytes before
loading them; a file whose pack is missing, another version or modified is
refused with the install line, never skipped. Declare the exact qualified
release and the packs you need as project dependencies and add:

```json
{
  "kibi": {
    "plugins": [{
      "package": "@getkibi/plugin-treesitter",
      "capabilities": { "kibi.symbol-extractor.v2": { "mode": "augment" } }
    }]
  }
}
```

The package contains the built-in grammar WASM, the queries for every language,
notices and integrity metadata. Analysis
does not download parsers, start language servers or execute consumer build tools.
It keeps a small pool of persistent workers that load each grammar once; a
worker that times out or fails is discarded and replaced. Its deadline and
resource limits contain parser failures; they are not a
sandbox for arbitrary plugin JavaScript. After a reviewed package rebuild,
`node scripts/qualify-source-analyzers.mjs --write` records its exact runtime
closure; the command without `--write` verifies it. CI and packing must pass
verification without rewriting approval. Update the package integrity manifest
before recording approval, and requalify the relocated tarball. See
[qualification](architecture/tree-sitter-qualification.md) and
[delivery scope](architecture/multilingual-source-analysis.md).

## Trust boundary

Explicit activation grants **code-execution trust** to the npm package. Module
evaluation can run arbitrary top-level code. Kibi cannot enforce a third-party
`network: false` declaration after import.

`permissions.network`, `permissions.metered`, and `permissions.secrets` are
**disclosure-only metadata** for operators and UIs, not an in-process sandbox.

Plugins cannot bypass completeness checks, Prolog, mutation gates, or proof.
Host validators stamp provider provenance (`pluginId`, mode, external,
network/metered, fallback).

## Privacy and cost

Semantic classifiers may receive claim keys, proposition text, and minimal role
or signal context. Prefer local/offline providers when possible. Metered
providers must declare `metered: true` and list required secret names.

## Testing

- Unit-test classifiers/packs/extractors against `@getkibi/plugin-sdk` validators
- Keep import side effects free of network I/O until an allowed capability call
- For optional providers such as Jev, cover missing key, timeout, and malformed
  responses with injectable clients and offline fixtures

## Vocabulary alignment contract

`rankSubjects({ clauses })` receives, per clause, a `claimKey`, the clause
`text`, the `proposedSubjectKey` Kibi would otherwise declare, and builtin
`candidates` (`subjectKey`, `score` in [0, 1], optional `title` and
`requirementTitles`). It returns one decision per clause: `choice` is one of the
candidate subject keys or `new_subject`, plus a `confidence` in [0, 1].

`compareClaims({ pairs })` receives pairs sharing a subject key (or predicate
name) whose signatures differ, and returns `{ pairKey, sameObligation,
confidence }` per pair. `sameObligation: true` only nominates the pair for
review; exact duplicates are detected by the deterministic `domain-redundancy`
check.

Results are validated by `validateRankSubjectsResult` and
`validateCompareClaimsResult`: foreign keys, duplicate keys, invented subjects,
and out-of-range confidences are rejected before they reach the plan.

## Check policy

`kibi.check-policy.v1` lets a plugin turn on stricter `kb_check` rules for the
projects that activate it, without running plugin code during checks. The
plugin's `package.json` names a JSON document:

```json
{ "name": "my-policy", "kibi": { "checkPolicy": "check-policy.json" } }
```

During `kb_check`, Kibi resolves each package activated for
`kibi.check-policy.v1` (only `augment` is accepted), reads that file from
inside the package root, and validates it with `validateCheckPolicyDocument`.
It never imports the module. A policy that is missing, escapes the package
root or fails validation blocks the check rather than silently switching off.
The plugin should also export the same document as `capabilities.checkPolicy`
so `validateKibiPlugin` and tooling can see it.

A document has a `contractVersion` (`kibi.check-policy.v1`), a kebab-case
`id`, a `title`, and two optional rule lists:

- **`ownership`** (rule `policy-ownership`): symbols whose `sourceFile`
  matches `include` (gitignore-style globs, minus `exclude`) and whose title
  matches `symbolTitlePattern` must implement a current requirement linked
  `requires_predicate` to an asserted fact of one of `requirePredicates`.
  Symbols tagged `exemptTag` and executable test symbols are skipped.
- **`markers`** (rule `policy-markers`): for every current requirement grounded
  in `patternPredicate`, the pattern is the fact argument at
  `patternArgument`. Each asserted `markerPredicate` fact whose
  `markerPatternArgument` names that pattern contributes the literal at
  `markerArgument`. Every source file implementing the requirement, plus its
  sibling files with the same stem and a `siblingExtensions` extension, must
  contain each marker (`_` and `-` spellings both match).

Rule ids must be unique across both lists, predicate names are snake_case and
argument indexes are zero-based. `@getkibi/plugin-ui` is the first-party policy.

## Optional UI design plugin

`@getkibi/plugin-ui` (experimental) ships a check policy that keeps React and
Angular components on their agreed design patterns. `/kibi-bootstrap` offers it
when `kb_plan_bootstrap` finds production `*.tsx`, `*.jsx` or `*.component.ts`
files (`pluginOffers`), unless the project already activated it or listed it
under `package.json` `kibi.declinedPlugins`. It declares no permissions and has
no runtime code path. The UI vocabulary it relies on (`ui_pattern`,
`same_pattern`, `pattern_marker`, `ui_container`) and component-scope proof for
pattern requirements are part of Kibi core. See
[packages/plugin-ui/README.md](../packages/plugin-ui/README.md) and
[ui-requirements.md](./ui-requirements.md).

## Reference extractor

`kibi.reference-extractor.v1` serves the `references` source-proof reader
for languages Kibi does not parse itself. A provider exposes `supports({path})`
and `extract({path, content, extract, callee?, key?, timeoutMs?})`, and
returns `{status: "ok", language, members, unresolved}` or a refusal
(`unsupported` or `failed`, with a `code` and `message`). It lists only what it
reads exactly and reports every construct it cannot read statically as an
`unresolved` row with its 1-based line and text; Kibi then refuses the read and
names those places, so a proof never rests on a guess. Results are checked
with `validateReferenceExtractionResult` from `@getkibi/plugin-sdk`. The capability
activates only in `augment` mode.

A proof is evidence, so the host uses a provider only when its installed files
match a release-qualified closure Kibi ships (the same list impact review
uses); an activated but unqualified provider is reported and never imported.
`@getkibi/plugin-treesitter` is the qualified provider today and reads Go, Java,
C# and Rust; see [proving-requirements.md](./proving-requirements.md) for what
each extract lists and refuses.

```json
{
  "devDependencies": {
    "@getkibi/plugin-treesitter": "3.0.0",
    "@getkibi/lang-go": "1.0.0",
    "@getkibi/lang-rust": "1.0.0"
  },
  "kibi": {
    "plugins": [
      {
        "package": "@getkibi/plugin-treesitter",
        "capabilities": {
          "kibi.symbol-extractor.v2": { "mode": "augment" },
          "kibi.reference-extractor.v1": { "mode": "augment" }
        }
      }
    ]
  }
}
```

A Go, Java, C# or Rust project without a `package.json` creates one that only
holds this list (`npm init -y`, then `npm install -D @getkibi/plugin-treesitter
@getkibi/lang-go`). `kibi init`, `kibi doctor` and `kb_plan_bootstrap` suggest the
plugin and the packs when such sources are tracked and it is not active for
proofs, and `kibi doctor` names a pack that is missing or not the version the
installed plugin pins.

Only files people write count toward a pack. A file matched by a
`package.json` `kibi.generatedPaths` glob, marked `linguist-generated` or
`linguist-vendored` in `.gitattributes`, or one that opens with a generator
marker (`@generated`, `Code generated ... DO NOT EDIT`, `auto-generated`),
counts only when the KB references it, for example as a symbol's `sourceFile`
or in a proof contract's `files`. A pack the project does not want can be
declined on its own:

```json
{
  "kibi": {
    "declinedLanguagePacks": ["@getkibi/lang-cpp", "@getkibi/lang-bash"]
  }
}
```

`kibi.generatedPaths` takes gitignore-style globs for codegen output that has
no header or attribute (`"generatedPaths": ["src/api/**", "!src/api/index.ts"]`);
a `!` pattern, like `linguist-generated=false`, marks a path as hand-written.
The same rules exempt generated files from the commit gate's requirement-link
check (see `kibi check --staged` in the CLI reference).

Kibi then stops suggesting a declined pack, and `kibi sync` and the staged check treat files
in its language as files no plugin reads: symbols there are placed by text
match, and a staged change to one gets a whole-file review instead of blocking
on the missing pack. A generated file whose pack is missing gets the same
review. A pack declined in the same commit as a source change in its language
takes effect from the next commit, like other analyzer settings.

## Schema objects

`kibi.schema-objects.v1` runs a project's schema migrations and reports the
objects they leave behind: each with a name, a definition that changes when what
the object enforces changes, the file that last changed it and, for tables,
columns and foreign keys, its facts as data. A provider refuses instead of
returning part of a schema, and names what its definitions leave out. Only
`augment` is accepted.

The files come from `package.json` `kibi.schemas`: `files` (globs relative to
the repository root), `dialect` (`postgresql` or `sqlite`), and
optionally `extensions` and `exclude`. A source proof of `format: sql` calls the
capability (see [Proving requirements](proving-requirements.md)), and so does
linking a requirement to a schema object (below); nothing else in Kibi does.

`@getkibi/plugin-sql` is the PostgreSQL and SQLite provider; see
[packages/plugin-sql/README.md](../packages/plugin-sql/README.md).

```json
{
  "kibi": {
    "schemas": [{ "files": ["db/migrations/*.sql"], "dialect": "postgresql" }],
    "plugins": [
      {
        "package": "@getkibi/plugin-sql",
        "capabilities": { "kibi.schema-objects.v1": { "mode": "augment" } }
      }
    ]
  }
}
```

### Linking a requirement to a schema object

Migrations are only added to, so a rule linked to the file that created a policy
says nothing about the file that later replaces it. With the plugin active and
the migrations listed in `kibi.schemas`, `kb_record` and `implementedBy` take the
object itself:

```json
{ "sourceFile": "db/migrations/001_init.sql", "symbol": "policy documents.tenant_isolation" }
```

- `symbol` is a name the provider reports ([object names](../packages/plugin-sql/README.md#object-names)).
  The kind word can be left out when only one object goes by the rest.
- `sourceFile` is any migration of the entry, and says which entry is meant.
- The symbol record holds the full name and the migration that last changed the
  object. When another entry runs that migration too, the record keeps the one
  you named.
  What counts as a change is what the plugin reports: on PostgreSQL, a column
  added to a table changes the column, not the table; on SQLite, the table's
  definition is its whole `CREATE TABLE` text.
- A new link of the object finds that record, brings it up to date and keeps its
  id, but only when the recorded file belongs to this entry alone: a migration no
  other entry runs, or a deleted path as below. When another entry has come to
  run the recorded migration too, the record is left as it is and a new one is
  made.
- The object must be in the schema as the whole entry leaves it. An unknown name
  is refused with the nearest names, a name of several objects with each full
  name, and a schema that cannot be read with the reason. `planned: true` is not
  accepted for a schema object, and the call offered after that refusal leaves it
  off. A call refused for its shape, such as a missing or unknown field, is
  offered back with `planned` still in it, so leave it out yourself.
- When the record's migration is deleted, as after a squash, `kibi check` lists
  it as a missing source like any deleted code file. Link the object again, with
  a current migration, and the same record moves to it when the deleted path
  matches the `files` (less `exclude`) of this entry and of no other. A glob
  such as `db/migrations/*.sql` or `prisma/migrations/*/*.sql` still matches the
  deleted path. A new record is made instead, and the old one is left as it is,
  when nothing tells whose the deleted path was: `files` lists the migrations
  one by one, the folder was renamed along with its pattern, or two entries'
  patterns take the path. Remove the old record's links then.

### Reviewing an edit of a linked object

`kibi review-firm-edit` takes a linked object as a symbol, with the record's
migration as its `sourceFile`. The receipt binds to the object's definition,
which the plugin reads from what a commit would hold: the index with
`staged: true`, else the index with every change Git does not ignore added to
it. Either way the files are read as Git stores them, so a review recorded before
staging still counts.

### The commit check

`kibi check --staged` treats a linked object whose definition the staged
migrations change, or that is gone after them, as edited code of its
requirements. It compares the object's definition as the base of the commit and
as the commit hold it, running the migrations of the object's entry. Where the
commit only appends migrations to the entry's run and they neither made nor
changed the object, only the staged migrations run; otherwise both sides do.
Both sides, `package.json` among them, are read from Git, so what is not staged
plays no part. For a merge commit the base is the one the other staged checks
use. The plugin runs only when the change can alter a linked schema: it touches
a migration or `package.json`'s `kibi.schemas` or `kibi.plugins`, adds a `.sql`
file that no entry runs or excludes, moves a record, or needs a verdict on the
object. A repository that links no object never runs any of this.

A comment inside a linked function's body is part of its definition, so editing
it asks for a review, while a comment elsewhere in a migration changes no
definition and asks for nothing.

Answer a change as you would for a function:

- the rule still holds: record `keeps` with `kibi review-firm-edit` and stage the
  receipt;
- the rule changes: supersede it with the words of the person who changed it;
- the object is dropped or no longer meant: supersede the rule, or remove the
  link and record the review of the removed code.

The check also blocks when it cannot judge:

- `schema_plugin_missing`: the SQL plugin is not installed or not active. In CI,
  install the project's dependencies, the plugin among them, before the check.
- `schema_snapshot_failed`: the staged migrations or `package.json` cannot be
  read, or the migrations do not run. A migration that Git ignores is not part
  of a commit, and the message names those the entries take in.
- `schema_entry_missing`: no entry runs the record's migration any longer.

When the migrations of the base do not run but the staged ones do, the check
does not block: it asks for a review of each linked object, so a repair can be
committed. Edit hooks and `kb_check` do not run migrations.

A commit that appends a migration pays for one schema read, about 10 seconds for
200 PostgreSQL migrations; one that needs both sides pays for two.

## Search hints plugin

`@getkibi/plugin-search-hints` implements `kibi.search-hints.v1` with the bundled,
MIT-licensed potion-retrieval-32M static embedding (int8, about 33 MB) and a pure
JavaScript tokenizer checked against the upstream one. It needs no network,
native code or model download. It ships with Kibi and is on by default: a
project that names no `kibi.search-hints.v1` provider in `kibi.plugins` and has
not declined the plugin gets it as the `replace` provider, loaded from Kibi's
own install. Its provider stamp shows `external: false`; a provider the project
configured shows `external: true`. A `kibi.plugins` entry for the capability, in
any mode and from any package, takes the place of the default.

The embedding is English-only. Turn the default off when the knowledge base is
not written in English, when the environment does not allow a bundled model, or
when another provider is configured instead, by listing the package in
`kibi.declinedPlugins`:

```json
{
  "kibi": {
    "declinedPlugins": ["@getkibi/plugin-search-hints"]
  }
}
```

On every decision search, the host sends the question and each decision with the scenarios, tests and facts it links (title, statement and body, up to 2000 characters each; up to 50,000 entities), fuses the scores of the decisions with the word ranking, and lists up to seven decisions related by meaning as `queryAnalysis.hints`. Entity vectors are cached under Kibi's runtime directory and rebuilt only for entities whose text changed. The first call in a process may take 3 seconds while vectors are built; later calls get 0.5 seconds, and a slower provider leaves that search ranked by words alone.
Bootstrap does not offer it: it is already active. See [packages/plugin-search-hints/README.md](../packages/plugin-search-hints/README.md).

## Search rerank plugin

`@getkibi/plugin-search-rerank` implements `kibi.search-rerank.v1` with
mixedbread-ai/mxbai-rerank-xsmall-v1 (int8 ONNX, Apache-2.0). It ships with Kibi
and is the default `replace` provider on the same terms as search hints. After the
word and meaning rankings are fused, it reads the question next to each of the
ten leading cards and reorders them, unless the first stage already leads
clearly. `queryAnalysis.rerank` carries the provider stamp, `applied` and any
diagnostics.

Neither the model (about 96 MB with its tokenizer) nor the ONNX runtime is part
of the install. The first search downloads both in a background process into the
user's cache (`$XDG_CACHE_HOME/kibi` or `~/.cache/kibi`) and answers without
them. CI and test runs start no download.

- The model is pinned to one revision and each file verified by SHA-256.
- The runtime is `onnxruntime-node` 1.31.1 and `onnxruntime-common` 1.31.1 from
  the npm registry (`registry.npmjs.org`, whatever registry the package manager
  is configured with), each tarball verified against its pinned sha512 before
  anything is unpacked. Only the JavaScript and this platform's CPU binaries are
  written, and no install script runs. The download is about 115 MB; what stays
  is about 46 MB (macOS arm64), 48 MB (Linux x64), 26 MB (Linux arm64) or 33 MB
  (Windows).

The runtime has builds for Linux and Windows on x64 and arm64 and for macOS on
arm64. Elsewhere (Intel Macs) nothing is downloaded and search answers as before.
`kibi doctor` reports `runtime-missing`, `model-missing`, `downloading`,
`ready`, `runtime-unavailable` or `disabled`.

Turn it off with `KIBI_SEARCH_RERANK=0`, or per project:

```json
{
  "kibi": {
    "declinedPlugins": ["@getkibi/plugin-search-rerank"]
  }
}
```

The plugin also labels an answer `governing`, `weak` or `low confidence`. The
label is advisory and hides nothing. It compares the model's best score with the
scores the knowledge base's own requirement titles get from requirements of
other areas, computed in the background; until those exist a fixed prior stands
in, so every search is labelled. A leading requirement implemented in a file the
search names raises the label, and the lack of such a link lowers nothing. See
[packages/plugin-search-rerank/README.md](../packages/plugin-search-rerank/README.md).

A provider gets `requirements()`, every requirement of the knowledge base with
its subject keys, superseded ids and implementing files, and `contextPaths`, the
files the search is about.

## Optional Jev provider

`@getkibi/plugin-jev` implements `kibi.semantic-classifier.v1` and
`kibi.vocabulary-alignment.v1` via TypeSafe Jev (`@typesafe-ai/sdk`). Each is
activated separately. It is **not** a default CLI or MCP dependency.

- Install and activate explicitly (see [install.md](./install.md))
- Set `TYPESAFE_API_KEY` via Kibi env bootstrap (same for every MCP host):

```bash
mkdir -p ~/.config/kibi
printf '%s\n' 'TYPESAFE_API_KEY=...' >> ~/.config/kibi/env
```

  Optional project override: `<workspace>/.env.kibi`. Process env wins;
  `KIBI_ENV_FILE` replaces the project path; legacy `.env` fills gaps only.
  Those workspace files may set only provider secrets and `KIBI_JEV_*`
  settings; Kibi ignores other `KIBI_*` keys and process variables there (see
  [Environment files](cli-reference.md#environment-files)).
  Never store the key in `package.json`. Restart long-running MCP after changes.
- Optional `KIBI_JEV_MODEL` (default `jev-latest`; empty or whitespace is unset)
- Optional `KIBI_JEV_TIMEOUT_MS`, a positive integer of at most 120000. Malformed values fail with a provider diagnostic that includes the effective model and not the API key
- Explicit `JevSemanticClassifierOptions.model` and `timeoutMs` override those environment defaults. They are a programmatic constructor API, not fields in `package.json`
- Importing the package, or leaving it installed but inactive, performs no TypeSafe client or network call
- On failure Kibi falls back to the builtin classifier with an advisory warning
- Requirement modeling (`kb_model` mode `requirement`) does not invoke the classifier. External semantic classifiers run from the semantic advisor (`kb_model` mode `analyze`), `kb_compile_intent`, and — for offline (`permissions.network: false`) providers only — `kb_plan_bootstrap`
- Vocabulary alignment (`rankSubjects` as a `choice` over the builtin top 5 plus `new_subject`; `compareClaims` as a `noul` per pair) runs from requirement modeling (`kb_model` mode `requirement`) and — for offline (`permissions.network: false`) providers only — `kb_plan_bootstrap`, when `kibi.vocabulary-alignment.v1` is activated
- Live tests require both `KIBI_JEV_LIVE_TEST=1` and `TYPESAFE_API_KEY`
- `kibi doctor` reports first-party Jev secret source labels and model/timeout without importing the plugin or leaking values

See also [packages/plugin-jev/README.md](../packages/plugin-jev/README.md).

## Optional offline neural providers (`@getkibi/plugin-local-semantic` and `@getkibi/plugin-onboarding`)

- `@getkibi/plugin-local-semantic` (`KLSM v3` quantized `int8` runtime, zero network, zero secrets) implements `kibi.semantic-classifier.v1`, `kibi.vocabulary-alignment.v1`, `kibi.property-alignment.v1`, and `kibi.ontology-pack.v1` across Kibi's 78 predicate schemas. `kb_plan_bootstrap` offers it when the repository has at least five Markdown documents to read (README, changelog, license, contributing, code of conduct and security files, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/`, `.changeset/`, vendored and build output and the KB itself do not count) and neither `@getkibi/plugin-local-semantic` nor `@getkibi/plugin-jev` is configured or declined. The offer activates all four capabilities in `shadow` mode, so the model's answers are not applied, until a retrained bundle passes the gates in [ml-model-iteration.md](./ml-model-iteration.md).
- `@getkibi/plugin-onboarding` (`KLOM v1` quantized `int8` runtime, zero network, zero secrets) implements `kibi.onboarding-harvester.v1` for `kb_plan_bootstrap`, harvesting non-modal Markdown spans (`normative_intent`, `rationale`, `observation`, `open_question`, `ignore`), surfacing undocumented non-credential policy constants as `bootstrap:code-invariant` observation facts (citing name, path, and line without copying source literals), and attaching cross-modal `suggested_implements` and `suggested_test` traceability hints onto planned requirement candidates.
- During `kb_plan_bootstrap`, `filterResolutionForOperation` excludes any external provider that declares `permissions.network: true` so bootstrap plans remain offline, read-only, and hash-deterministic.

See [packages/plugin-local-semantic/README.md](../packages/plugin-local-semantic/README.md) and [packages/plugin-onboarding/README.md](../packages/plugin-onboarding/README.md).

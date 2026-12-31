# Proving Requirements

This guide explains how a requirement goes from "implemented" to "tested":
fresh evidence from any proof producer, bound to the current code snapshot,
evaluated against explicit proof obligations, and recorded in an ordered
proof history that only ever drops receipts that can no longer decide proof.

Kibi does not support test runners. Kibi supports **proof evidence**.
Playwright, pytest, JUnit, TAP, Go tests, shell commands, database harnesses,
device farms, and proprietary systems are all just producers of
`kibi.proof-run.v1` artifacts. Producers report what happened; **Kibi
evaluates proof**.

## The proof chain

```
REQ-* --specified_by--> SCEN-* --verified_by--> TEST-* <--executable_for-- SYM-*
                                                   ^----covered_by---- SYM-*
TEST-* --proof_contract--> obligations --integration--> configured producer
```

A requirement counts as **tested** (`proofStatus: tested`, evidence level
`tested`) only when every required proof obligation
on its contracted test has fresh, passing evidence at the required
`verification_scope` and `verification_perspective`:

- bound to the **current workspace snapshot**,
- bound to the current **proof contract hash** and **execution fingerprint**,
- derived from a validated `kibi.proof-run.v1` artifact (never caller-authored),
- the newest valid receipt within the 7-day freshness window.

## The three integration levels

Bootstrap picks the strongest available mechanism automatically; every project
has a floor.

| Level | Mechanism | Fidelity | Example |
| --- | --- | --- | --- |
| 1 | Native producer | Complete attempt history, native IDs, per-target results | Playwright with `@getkibi/cli/playwright-reporter` |
| 2 | Standard-format adapter | Native-case outcomes; retry history per source format | pytest/JUnit XML, Go/TAP |
| 3 | Command proof | Aggregate process outcome bound to contracted obligations | `cargo test`, custom scripts |

Level 3 is the universal fallback: **if the project can run a command and
observe its exit code, the project can prove requirements with Kibi.**

## The canonical command: `kibi prove`

```bash
kibi prove --all            # prove every proof-bearing test
kibi prove --test TEST-mcp-search-discovery  # one test
kibi prove --requirement REQ-cli-check
kibi prove --integration self-proof
kibi prove --stale          # only tests without a current passing receipt
kibi prove --all --expiring-within 48  # also tests whose receipt expires within 48 hours
kibi prove --all --resume   # continue an interrupted run
kibi prove --all --shard 2/3  # the 2nd of 3 disjoint parts, for parallel CI
```

`--stale` narrows any selector (all tests by default) to the tests whose
receipt is missing, stale, failed or bound to an older contract, judged the
way coverage judges them, so re-proving after a change only reruns what the
change invalidated.

A passing receipt is current for seven days. `--expiring-within <hours>` is
`--stale` judged that many hours ahead, so it also selects the tests whose
receipt will have aged out by then. Running it on a schedule refreshes
receipts before the age limit turns the proof gate red with no commit having
changed anything; the repository's own `receipt-refresh` workflow does this
daily with `--all --expiring-within 48` and opens a pull request with the
refreshed receipt files.

Receipts are written as each integration finishes, and `kibi prove` prints
each integration it starts and ingests on stderr. When a long run is stopped,
rerun the same selector with `--resume`: integrations already ingested at the
same workspace snapshot, for every test the run selects, are skipped (the
record lives in `.kb/proof/runs/prove-progress.json`). After the workspace
changes, `--resume` runs everything again.

To spread a long run over several CI runners, give each runner the same
selector and `--shard K/N` (`1/N` to `N/N`). The parts are disjoint and
together hold every selected test, so the receipts from all runners are
exactly one full run. `kibi prove --all --list` (with or without `--shard`)
prints the selected ids, which a join job can compare against the union of the
shards before it gates on fresh evidence.

When `--test`, `--requirement` or `--stale` selects a subset and the
integration's producer is `playwright`, a direct `playwright test` command is
narrowed to the selected tests' `proof_bindings[].source_file` spec files, so
proving one test runs its specs instead of the whole suite. Narrowing needs a
`source_file` on every selected test's bindings; otherwise, or when the
command is a wrapper such as `npm run e2e`, the whole integration runs and
`kibi prove` says why, on stderr and in the JSON summary's `notNarrowed`
list (`{"integration", "reason"}` per integration). Every producer gets the
selected tests' bound files in `KIBI_PROOF_SOURCE_FILES` (a JSON array), so a
wrapper can narrow itself. A narrowed run's artifact records the narrowed
command; Kibi accepts it for a test only when the appended arguments are the
spec files of the tests ingested from that run and include every spec file of
that test.

For each configured integration, `kibi prove`:

1. captures the workspace snapshot,
2. runs the integration's producer **once**,
3. revalidates the snapshot (proof execution must not change tracked state),
4. validates the complete `kibi.proof-run.v1` artifact,
5. evaluates it independently against every selected test's proof contract,
6. derives idempotent `kibi.proof-receipt.v2` receipts and appends them
   (re-checking any certificate the run left, see
   [Certificate proof kinds](#certificate-proof-kinds)),
7. reports gaps with expected versus received values.

One suite run can satisfy many TEST contracts; unrelated results are ignored
per contract.

### CI proof reuse for pull requests

The canonical `kibi.workspace-snapshot.v2` verification snapshot, rather than a
Git commit or branch name, identifies the source state proven by Kibi. On each
successful `develop` push, the strict proof workflow uploads a
`kibi-proof-attestation` artifact with the snapshot version and hash, source
commit, outcome, and workflow run provenance. The artifact is emitted only
after full proof, baseline enforcement, and report generation succeed.

For a PR targeting `master`, the same workflow checks out GitHub's merge
commit and computes its snapshot through Kibi's production snapshot code. It
reuses proof only for a same-repository `develop` PR whose head still equals
the current `develop` branch, whose checkout is the expected merge commit,
and whose exact head has one successful `develop` push proof run with a matching
attestation. If the canonical snapshots match, the workflow records a reused
proof decision and skips the full proof steps. If lookup, provenance, version,
or snapshot comparison is uncertain, it runs the full proof on the merge
checkout using the `master` KB branch identity.

For a same-repository PR targeting `develop`, the workflow compares the merge
commit's snapshot with the attestation of the PR's base commit instead. The
snapshot leaves out general `docs/`, release changesets and the derived `.kb/`
trees, so a PR that only changes those paths has the same snapshot as its
already proven base and skips the full proof. Any change to code, tests,
requirements, symbol manifests, `README.md` or the docs site changes the
snapshot and runs the full proof. Scheduled, manual, fork, and push proof runs
remain full runs.

Reuse is a CI gate decision only. It does not execute tests again, create new
proof receipts, or attach `master` to the `develop` KB branch. The decision
artifact and job summary say whether proof ran or was reused. Attestation
artifacts expire after seven days; expiration simply causes a full proof run.

## Proof contracts

A `TEST-*` entity declares its semantic obligations:

```yaml
verification_scope: end_to_end        # unit | integration | end_to_end
verification_perspective: consumer    # internal | consumer
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof             # id in .kb/proof/integrations.json
  required_proofs:
    - symbol_id: SYM-e2e-packed-cli-check
      target: default                 # browser, runtime, db, device, or default
  success_policy: all_required_first_attempt
proof_bindings:                       # optional provenance metadata
  - symbol_id: SYM-e2e-packed-cli-check
    target: default
    native_id: documentation/tests/e2e/packed/cli-workflows.test.ts::check
```

Contracts are semantic. Native test IDs, aliases, and source coordinates live
in `proof_bindings`, not in the contract. Bindings never replace obligations;
they help adapters map native results to symbols.

### Explicit obligations, not Cartesian matrices

Each `required_proofs` entry is an explicit `(symbol_id, target)` pair. A
suite must demonstrate exactly what the contract declares — no implicit
`cases × projects` combinations.

## Certificate proof kinds

A test samples cases. When a requirement is about a finite domain (every
entity type, every evidence level, every built-in schema), a test can cover
every case, and Kibi can then report the requirement as **proved** instead of
tested. The contract says so with `kind`:

| Kind | Checker | Evidence it supports |
| --- | --- | --- |
| `e2e` (default), `example`, `property` | the test runner | tested |
| `exhaustive` | the test checks every member of a domain it imports from the code | proved |
| `typecheck` | Kibi compiles a witness that fails to compile when a member goes unhandled | proved |
| `arithmetic` | Kibi decides a one-variable claim exactly from the typed facts in `constraint_source` or the code constants in `value_source` | proved |
| `smt` | Kibi re-runs z3 or cvc5 on a query that asserts those assumptions and needs `unsat` | proved |
| `rule` | Kibi calls the code's predicate functions on every combination of the finite domains the code exports and model checks a rule, predicate or every-member claim | proved |
| `state_machine` | Kibi reads the code's transition table or next-state function and checks the transitions, initial, terminal or reachable states a claim names | proved |
| `regex` | Kibi decides whether the code's pattern (or string constant) accepts exactly the strings a string fact describes | proved |
| `source` | Kibi reads a project source itself (a JSON or YAML file, a glob, an OpenAPI document, the references the code makes, a data schema, a route table, a validator) and decides a set, field or middleware claim against it | proved |

"Proved" here is what the certificate supports; a requirement is proved only
for the claims a certificate binds to (see "Binding a certificate to claims").

```yaml
proof_contract:
  version: kibi.proof-contract.v1
  integration: self-proof
  required_proofs:
    - symbol_id: SYM-test-evidence-levels-exhaustive
      target: default
  success_policy: all_required_first_attempt
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-evidence-levels   # the symbol that defines the domain
```

`exhaustive` and `typecheck` need `domain_source`; `typecheck` also needs
`witness: {path}`. `arithmetic` and `smt` need `constraint_source: {fact_ids:
[...]}`, the typed numeric `property_value` facts (one subject and property,
`value_type: int` or `number`) the claim rests on:

```yaml
  kind: arithmetic
  constraint_source:
    fact_ids: [FACT-RETRY-MIN, FACT-RETRY-MAX]   # retry_count >= 0, retry_count < 4
```

The arithmetic certificate's variable is the facts' `property_key`, its
assumptions are exactly the facts' constraints and its claim is what the
test proves from them; an SMT query declares the property as a constant and
asserts each fact constraint (`(assert (>= retry_count 0))`) before the
negated claim. These kinds prove that the knowledge base's facts entail the
claim; they say nothing about code that does not follow those facts, so pair
them with a test of the code when the code is what matters. A certificate-kind test leaves a `kibi.code-certificate.v1`
JSON file in the directory `kibi prove` names in `KIBI_PROOF_CERTIFICATES`
(outside `kibi prove` the variable is unset and nothing is written). The
`@getkibi/cli/proof-certificates` module builds and writes them:

```ts
import {
  exhaustiveCertificate,
  failedMembers,
  writeCodeCertificate,
} from "@getkibi/cli/proof-certificates";
import { EVIDENCE_LEVELS } from "../src/evidence-levels.js";

const certificate = await exhaustiveCertificate({
  testId: "TEST-evidence-levels-exhaustive",
  domain: { symbolId: "SYM-cli-evidence-levels", members: EVIDENCE_LEVELS },
  check(level) {
    // throw when the claim fails for this member
  },
});
writeCodeCertificate(certificate);
expect(failedMembers(certificate)).toEqual([]);
```

### Where the domain comes from

`domain_source.symbol_id` names the symbol that defines the domain. Kibi
loads that symbol's file and reads one export from it: the symbol's title by
default, or `domain_source.export` when the export has another name (a symbol
titled `ENTITY_LANES` whose export is `entityLanes`, or a module-level
anchor):

```yaml
  domain_source:
    symbol_id: SYM-order-status
    export: OrderStatus
```

When the export is a list of records, such as an operation catalog,
`domain_source.field` names the field of each record that is the domain
member, and the certificate's members are that field's values
(`key: (operation) => operation.name` in `exhaustiveCertificate`). A record
without the field fails the read. `field` applies only to `exhaustive`.

```yaml
  domain_source:
    symbol_id: SYM-operation-catalog
    field: name
```

- **TypeScript and JavaScript**: Kibi tries bun, then the workspace's own
  `tsx` (`node_modules/.bin/tsx`), then node with type stripping and a
  resolve hook that maps extensionless and `.js` relative imports to their
  `.ts` sources. A domain whose module imports runtime-only dependencies
  needs one of these runners to resolve them.
- **Compiled output**: when the proof file imports the domain from build
  output (`dist/status.js`), Kibi maps the import back to the source through
  the nearest `tsconfig.json` (`outDir` to `rootDir`) before checking that the
  proof file imports the domain.
- **Python**: a `.py` domain is loaded with the first interpreter found among
  `KIBI_PYTHON`, the active virtualenv (`VIRTUAL_ENV`), a `.venv` or `venv`
  directory from the domain file's directory up to the workspace root, then
  `python3` (or `python`) on `PATH`, so the domain's own dependencies import.
  It is imported under its package name so absolute and relative imports
  inside it resolve. When loading fails, the rejection quotes the exception
  line of the traceback (`ModuleNotFoundError: No module named 'x'`).
  An `Enum` contributes its member values, a `dict` its keys, and a list,
  tuple, set or frozenset its items. The proof file must import the module
  (`from app.status import OrderStatus`, `from .status import OrderStatus` or
  `import app.status`).
- **SWI-Prolog**: a `.pl` or `.plt` domain is loaded with the same
  SWI-Prolog Kibi runs on (`KIBI_SWIPL`, then the bundled runtime, then
  `swipl` on `PATH`). A module file loads as its module and a plain file into
  `user`. `export` names a predicate indicator (`status/1`, `phrase//1` or
  `operators:operator/2`), and the domain is the distinct solutions of its
  argument. For a predicate with more than one argument, `arg` names the
  1-based argument that holds the members (`arg` and `field` are not both
  allowed). Kibi refuses a read whose solutions leave that argument unbound,
  a predicate with more than 100,000 solutions, and a predicate with several
  arguments and no `arg`. Members are atoms and strings as text, numbers as
  written. The proof file must name the predicate and load its file
  (`:- use_module('../prolog/operators')`, `library(operators)` for a pack's
  `prolog/` directory, `consult/1` or a `:- [...]` list), or be the `.plt`
  file beside it. A value_source reads a predicate with one solution that is
  a number, and the rule, state_machine and regex kinds below read Prolog
  predicates too.

A Python test has no helper module: it writes the certificate JSON itself to
a file in the directory named by `KIBI_PROOF_CERTIFICATES` (skip writing when
the variable is unset):

```python
import json, os
from app.status import OrderStatus

members = [m.value for m in OrderStatus]
results = [{"member": str(m), "outcome": "passed"} for m in members]  # check each
directory = os.environ.get("KIBI_PROOF_CERTIFICATES")
if directory:
    os.makedirs(directory, exist_ok=True)
    with open(os.path.join(directory, "TEST-order-status-exhaustive.json"), "w") as f:
        json.dump({
            "version": "kibi.code-certificate.v1",
            "kind": "exhaustive",
            "test_id": "TEST-order-status-exhaustive",
            "domain": {"symbol_id": "SYM-order-status", "members": [str(m) for m in members]},
            "results": results,
        }, f)
```

A SWI-Prolog test writes its certificate with the `kibi_certificate` module
the kibi-usage skill ships in `resources/prolog-proofs.md` (copy it into the
project's test directory). It reads the domain with `findall/3` over the
predicate, never a hand-written list:

```prolog
:- use_module('../prolog/operators').
:- use_module(kibi_certificate).
:- initialization(main, main).

operator_name(Name) :- operator(Name, _).

main :-
    findall(Name, operator_name(Name), All), list_to_set(All, Names),
    kibi_exhaustive_certificate('TEST-operators', 'SYM-operator', Names,
                                [N]>>atom(N), Certificate),
    kibi_write_certificate(Certificate).
```

```yaml
  domain_source:
    symbol_id: SYM-operator
    export: operator/2
    arg: 1
```

### Wiring a certificate test into the KB

A certificate only counts when the KB links it to the requirement it proves:

1. The proof file is an executable test symbol: `required_proofs` names it
   and it links `executable_for` to the test.
2. The domain symbol links `implements` to the requirement and `covered_by`
   to the test (and to the requirement's end-to-end test).
3. The test `validates` a scenario that the requirement is `specified_by`;
   that scenario's end-to-end test still has to pass.
4. The test has a `proof_contract` with `kind` and `domain_source`, and the
   integration's command runs the proof file.
5. The contract names the requirement claims the certificate proves in
   `proves` (see below).

`kibi proof explain REQ-...` shows each link it found, and
`certificateRejections` says why a certificate did not count.

### Case witnesses

A test can also record the inputs it actually ran and the outcome it saw, so a
case is "observed" rather than assumed. `kibi prove` sets
`KIBI_PROOF_CASE_WITNESSES` to an empty directory of its own (never the
certificate directory). The test appends one JSON object per line to
`<test_id with characters outside A-Za-z0-9._- replaced by _>.jsonl` there. The
format is plain JSON lines, so a test in any language writes it by appending a
line; TypeScript tests call `recordCaseWitness` from
`@getkibi/cli/proof-certificates`, which does nothing outside `kibi prove`.

```json
{"version":"kibi.case-witness.v1","test_id":"TEST-x","subject":"workspace","property":"owned_count","value":5,"outcome":"rejection","fact":"FACT-x","steps":[{"action":"create_workspace","input":{"n":5},"outcome":"rejection"}]}
```

- `version`, `test_id`, `subject`, `property`, `value`, `outcome` are required.
  `value` is a number, string, boolean or an array of them; `outcome` is
  `success`, `rejection` or `error`. `fact` (optional) limits the observation to
  one fact's cases.
- `steps` (optional) is an ordered list of `{action, input?, outcome?, state?}`.
  Kibi stores it and does not check it yet.
- After the run Kibi stores the test's observations on its receipt as
  `case_witnesses` (unknown keys dropped, deduplicated by
  subject/property/fact/value/outcome, sorted, at most 500;
  `case_witnesses_truncated: true` past that). A malformed line, or a line for a
  test outside the run, is reported as `case_witness_rejections` on the run in
  the `kibi prove` summary; it never fails the proof.
- Receipts with `case_witnesses` need KB schema 22 (`kibi migrate`). A Kibi release
  before schema 22 does not read such a receipt: it asks for an upgrade rather
  than quarantining the test.
- A test that witnesses every member of a domain the code defines proves a
  requirement that names those members: a set fact with `domain_source`
  (and `domain_field` for a list of records) makes `domain-member-uncovered`
  require a witness whose `subject` and `property` are the fact's and whose
  `value` is, or lists, each member the code's export holds (outcome other than
  `error`). A witness on a receipt older than the code waits for the next
  `kibi prove`. The proof ladder holds the requirement to the same witnesses:
  while a member the fact names has none, or the code has a member the fact
  does not name, it reports `domain_member_unwitnessed` or
  `domain_member_unnamed`, and the requirement is neither `tested` nor
  `proved`.
- Name `fact` when a test checks one bound of a range on purpose; without it,
  Kibi judges the value against all of the property's facts together (a value
  that `timeout_ms lte 120000` accepts but `timeout_ms gte 1` refuses is
  expected to be rejected).

### Binding a certificate to claims

A requirement's prose is split into claims (its `semantic_inventory`), and
each modeled claim is grounded by one typed fact. A certificate proves claims,
not requirements: the contract names them in `proves`, and Kibi derives from
each claim's fact what the certificate has to establish.

```yaml
proof_contract:
  kind: exhaustive
  domain_source:
    symbol_id: SYM-cli-evidence-levels
  proves:
    - CLAIM-3F2A9C0D11E4B7A8   # "The evidence levels are proved, tested, asserted and unverified"
```

| The claim's fact | Kind | What the certificate must establish |
| --- | --- | --- |
| a set fact (`value_type: set`, `value_set: [...]`) | `exhaustive` | the domain Kibi loads is exactly the fact's set |
| a set fact | `typecheck` | the domain export, as a type, is exactly the fact's set (Kibi compiles a set-equality witness itself) |
| a numeric fact (`value_type: int` or `number`, a comparison) | `arithmetic` | the certificate's claim is the fact's constraint (negated for `polarity: forbid`) |
| a numeric fact | `smt` | the query asserts the negation of the fact's constraint |
| a set fact with `property_key: required_fields` | `typecheck` | every member is a required, non-nullable field of the domain type (Kibi compiles that witness itself) |
| a set fact whose `property_key` names a predicate (`eq` or `includes`) | `rule` | the code decides the predicate true for every member |
| a rule fact (`kibi.logic.v1`, from `kibi model-requirement` with `logic`) | `rule`, `state_machine` | the rule holds for every assignment of its variables over the domains the code exports |
| a predicate fact (a ground atom, or a decision predicate such as `permission_rule`) | `rule`, `state_machine` | the code decides the atom as the fact says (for a decision predicate: the key arguments are allowed exactly when the effective decision is allow) |
| a set fact with `property_key` `transitions`, `states`, `initial_states`, `terminal_states` or `reachable_states` | `state_machine` | that projection of the machine is exactly the set (`transitions` members are spelled `from->to`) |
| a string fact (`eq`, `neq` or `matches`) | `regex` | the code's string meets the constraint, or the code's pattern accepts exactly the fact's string (`eq`), rejects it (`neq`) or accepts exactly the strings the fact's pattern matches (`matches`); `polarity: forbid` negates it, and a forbidden match means no string matches both |

A legacy `property_key: allowed_values` fact whose `value_string` joins the
members with `|` reads as a set fact. Each claim gets one binding per test,
recorded in the receipt's `claim_bindings`:

- **derived**: Kibi checked the certificate against the claim's own fact.
  Only a derived binding proves a claim.
- **attested**: the fact has no derivation for the kind (a boolean
  placeholder, a rule fact under `exhaustive`). The author says the
  certificate expresses the claim; Kibi reports it and counts it as tested,
  never proved.
- **rejected**: the key is not a modeled claim of a current requirement the
  test reaches through its scenarios, its fact is the wrong shape for the
  kind (a set fact under `arithmetic`), or the certificate does not establish
  the obligation. The reason says which.

Exhaustive and typecheck bindings also need the `domain_source` symbol linked
`covered_by` the test, so a change to the domain stales the proof. An
arithmetic or SMT certificate that reads its assumptions from facts proves
only that the facts entail the claim; its binding has scope `intent` and the
claim stays tested. To prove that the code satisfies the claim, read the
value from the code with `value_source` (instead of or with
`constraint_source`), link those symbols `covered_by` the test, and the
binding has scope `code`:

```yaml
  kind: arithmetic
  value_source:
    - symbol_id: SYM-retry-config
      export: MAX_RETRIES          # a number export; Kibi reads it itself
  proves:
    - CLAIM-0A1B2C3D4E5F6071       # "Clients retry at most 3 times"
```

A count claim over a collection reads the collection itself: with
`measure: count`, Kibi evaluates a list, set, map or object export and uses
its size, so "exactly 32 tools" needs no separate number kept beside the list
for the proof:

```yaml
  kind: arithmetic
  value_source:
    - symbol_id: SYM-tool-names
      export: TOOL_NAMES
      measure: count               # the number of members of TOOL_NAMES
  proves:
    - CLAIM-5D6E7F8091A2B3C4       # "There are exactly 32 tools"
```

A claim that every member of a closed set has a property ("Every currency in
GBP, ILS and ZAR must fail closed") is modeled as a set fact named for the
property: the semantic advisor proposes `property_key: fail_closed`,
`operator: includes` and `value_set: [GBP, ILS, ZAR]`, so the property stays in
the requirement instead of living only in the test. `includes` says every
listed member has the property and leaves the others open, so "every role in
owner and admin can invite" and "every role in owner, admin and member can
invite" are both valid facts; the code decides which holds. `eq` on a set
means exactly those members, and an `includes` fact contradicts an `eq` fact
on the same property only when it names a member the `eq` set leaves out.
A `rule` certificate derives an `includes` fact by checking the property on
each listed member, and a `typecheck` certificate derives one on
`required_fields`; the kinds that compare the whole set (`exhaustive`, a
set-equality `typecheck`, `state_machine`) reject an `includes` fact, because
they would read "at least these" as "exactly these".

Kibi judges bindings at ingest and judges them again whenever it reports
evidence: a binding whose fact changed since ingest (another set, another
bound), whose claim is no longer modeled, or whose certificate no longer
re-checks against the obligation is rejected. `kibi prove` prints each
binding as it ingests a receipt.

From schema 12 the blocking `proof-contract-claims` rule reports a
certificate-kind contract without `proves` and a named claim no certificate of
its kind could prove. `kibi migrate` pins `proves` where the test reaches
exactly one claim its kind can derive. For every other contract its review
lists each modeled claim the test reaches through its scenarios with the
binding a certificate of its kind would get (provable, attested only, or the
reason its kind cannot express the fact), so the person binding it knows which
keys to name and which facts to remodel.

### Rules, state machines and patterns

These kinds prove claims that are not numbers. In each one Kibi reads the
model from the code itself at ingest, with the same runners as an exhaustive
domain (TypeScript, JavaScript, Python or SWI-Prolog), needs the certificate to be that
model, and decides the claim exactly: nothing is sampled. Every symbol a
contract names must link `covered_by` the test.

A **rule** contract names the function behind each predicate the claims use
in `predicate_source`, and the export listing each argument type's values in
`domains`. Each function takes the predicate's arguments in order and returns
a boolean; Kibi calls it on every combination of its argument domains (up to
100,000 rows) and records the table. A rule holds when, for every assignment
of its variables, its head has the value the modality requires (true for
`assert`, `oblige` and `permit`, false for `deny` and `forbid`) wherever its
body holds and no exception applies. A domain's type name is also a
predicate of one argument that holds for its members (`role(R)`), so every
variable can be ranged over a domain. A failure names the assignment:

```yaml
  kind: rule
  predicate_source:
    can_share:
      symbol_id: SYM-can-share          # canShare(status, role) -> boolean
    archived:
      symbol_id: SYM-is-archived
      export: isArchived                # when the export is not the symbol's title
  domains:
    document_status:
      symbol_id: SYM-document-statuses  # ["draft", "active", "archived"]
    role:
      symbol_id: SYM-roles
  proves:
    - CLAIM-15C388CF1E89C595            # "Archived documents must never be shared"
```

```
rejected: the rule fails for V1=archived, V2=owner: the code decides can_share(archived, owner) is true, but the rule requires false
```

Rules with existential quantifiers, counts, temporal expressions or
durations are refused with the reason.

A **state_machine** contract names the transition table in `domain_source`:
an object or `Map` from each state to its next states (a list, a set, one
state, or an event map), or a list of `[from, to]` pairs. A next-state
function `next(state, event)` works too, with `domains: {state, event}` naming
the exports it is called on (a throw or `null` means no transition).
`initial_source` names the initial state, which reachable states need. A
statement such as "Invoice status transitions must be one of draft -> sent,
sent -> paid" is modeled as a `transitions` set fact; terminal, initial and
reachable states the same way. A rule over a machine can use `transition`,
`reachable` (one or more steps), `initial`, `terminal` and `state`.

A **regex** contract names the pattern in `pattern_source`: a `RegExp` or a
Python `re.compile(...)` (its flags included), or a string constant. A
dotted `export` (`BRAND.name`) reads one field of an object, dict or class
export, and the proof file counts as importing it when it imports `BRAND`. "Invoice
numbers must match `INV-[0-9]{6}`" is modeled as a string fact with
`operator: matches`, whose value is a JavaScript pattern (with the `u` flag)
that must match the whole string. Kibi compares the two languages exactly
(over well-formed UTF-16 strings, with each engine's own rules for `$`, `.`,
`\d` and case folding) and, when they differ, reports the shortest string
only one of them accepts:

```
rejected: the code's pattern /INV-\d{6}/ does not accept exactly the strings matching /INV-[0-9]{6}/: "0INV-000000" is in the code's pattern only
```

Only the regular subset is decided: backreferences, lookaround, `\b`,
Unicode property escapes, the `g`, `y`, `m` and `v` flags (Python
`MULTILINE`, `VERBOSE` and `LOCALE`), Python `\d` and `\w` without
`re.ASCII`, and non-ASCII letters under case-insensitive matching are refused
with the reason. The certificate builders are `ruleCertificate`,
`stateMachineCertificate` and `regexCertificate` in
`@getkibi/cli/proof-certificates`; `failedCalls` lists predicate calls that
threw.

In SWI-Prolog each symbol names a predicate indicator. A rule predicate is
called once per row with one argument per argument type and its success or
failure is the row's value; an arity that differs from the argument types is
refused. A transition table is a predicate of arity 2 (`From, To`) or 3
(`From, Event, To`) whose solutions are the edges; a next-state predicate
`next(State, Event, Next)` is driven over its `domains` instead. A pattern is
a predicate with one solution that is an atom or string, read like a string
constant. The `kibi_certificate` module has
`kibi_rule_certificate/4`, `kibi_machine_certificate/5` and
`kibi_pattern_certificate/4` for these kinds. One certificate reads one
language: a contract that mixes a Prolog domain with a TypeScript predicate
is refused.

### Project sources: routes, schemas, configuration and references

Many claims in a real product are about sets the project already declares:
every route under `/api` runs the auth middleware, every table has
`created_at`, the app reads only the environment variables in the deploy
docs, a module never imports `node:fs`, every validator field the API
accepts is a column of the table. A **source** proof reads that set from the
project itself and decides the claim; the test does not have to compute or
list anything. The contract names the source:

```yaml
  kind: source
  source:
    reader: routes
    file: src/app.ts
    export: app            # a Hono or Express app, or a function returning one
    path_prefix: /api
    names_from: [src/middleware.ts]   # name middleware by the export they are (or that makes them)
  proves:
    - CLAIM-...            # "Every route under /api must use requireAuth"
```

| Reader | Reads | `select` |
| --- | --- | --- |
| `json`, `yaml` | `file` at `path` (dotted, or a JSON pointer) | `keys`, `values`, `items` |
| `glob` | the files `pattern` matches (`capture: true` reads what each `*` and `**` matched, joined with `/`: `i18n/**/*.json` reads `finance/de` from `i18n/finance/de.json`) | |
| `openapi` | `file`'s operations (`GET /invoices`) | `operations`, `unsecured_operations`, `security_schemes`, `responses` |
| `references` | the code in `files` (TypeScript, JavaScript, Python, SWI-Prolog; Go, Java, C#, Rust, PHP, C, Bash and Terraform/HCL through `@getkibi/plugin-treesitter`): `extract` `env`, `imports`, `calls`, `string_args` (with `callee`), `thrown` (the class of `throw new X()`, or the factory of `throw createX()`) or `property` (with `key`; not in Prolog) | |
| `schema` | `format: drizzle` or `prisma` (`file`), or `sql` migrations (`files`) as the database they build, read through `@getkibi/plugin-sql`; `table` filters by name or glob | `tables`, `columns`, `required_columns`, `nullable_columns`, `foreign_keys` |
| `routes` | a Hono or Express app's route table, with the middleware that runs before each route (mounted routers included); `path_prefix` keeps the routes under a prefix | `routes`, `middleware` |
| `validator` | a zod or valibot object (or one wrapped in refine, transform or pipe; any field that is a Standard Schema), or a pydantic model | `fields`, `required_fields`, `optional_fields` |
| `prolog` | `file`'s facts with `functor` (`requires/1` in `pack.pl`): argument `arg` (or the only one) of each, a list contributing its items, in file order | |

Details that decide what a reader sees:

- **Environment variables.** `extract: env` reads `process.env`,
  `import.meta.env` (without Vite's built-ins `MODE`, `BASE_URL`, `PROD`,
  `DEV`, `SSR`), `Bun.env` and `Deno.env.get` in TypeScript and JavaScript,
  and `os.environ` and `os.getenv` in Python, through casts
  (`(import.meta as X).env`), `!` and parentheses. An environment object, or
  `import.meta` itself, handed to a variable or a function fails the read,
  because its later reads could use any name. A framework's own runtime
  object (`globalThis._NGX_ENV_`) is not an environment object Kibi reads.
- **Names in JavaScript and TypeScript.** What a file imports is read under
  the name it is bound to: `import { execSync as run } from "child_process"`
  makes `run()` a call of `child_process.execSync`, `import * as cp` and
  `const cp = require(...)` make `cp.execSync()` one, and `import { env }
  from "node:process"` or `const { env } = process` make `env.X` an
  environment read. `node:` names of Node's built-in modules are listed under
  both spellings, `globalThis.process` and `global.process` are `process`,
  and `f.call(...)`, `f.apply(...)` and `f.bind(...)` call `f`. An imported
  function used as a value (`const f = cp.execSync`, `[execSync].forEach(...)`)
  is listed as called, and a built-in module handed on is listed as
  `module.*` (any of its members may be called). A module loaded in place
  (`process.getBuiltinModule`, `createRequire(url)(...)`, `import()`) is read
  only when a member of it is called directly; otherwise an environment read
  through it, a non-literal specifier, and code built from text (`eval`,
  `new Function`, `vm`) fail the read.
- **Symbolic links.** A link to a file that `files` matches is read as that
  file, as git and compilers read it. Links to folders are not walked.
- **SQL migrations.** Kibi reads no SQL itself. `@getkibi/plugin-sql` runs
  the migrations in an embedded PostgreSQL (PGlite), or in SQLite for an entry
  whose `dialect` is `sqlite`, and the proof is decided on the tables, columns
  and foreign keys of the database they leave. Install
  it, activate it and name the migrations in `package.json`:

  ```json
  {
    "kibi": {
      "schemas": [{ "files": ["migrations/*.sql"], "dialect": "postgresql" }],
      "plugins": [
        {
          "package": "@getkibi/plugin-sql",
          "capabilities": { "kibi.schema-objects.v1": { "mode": "augment" } }
        }
      ]
    }
  }
  ```

  The whole `kibi.schemas` entry that lists the claim's `files` is run, with its
  `extensions` and without its `exclude`d files; one entry has to list them all.
  The files run in the order of the patterns in `files`, each pattern's matches
  in path order, a literal path where it stands. Where two paths first differ in
  a number, or one name there starts the other (`1.0`, `1.0.1`), the files must
  run in the names' order (numbers as numbers), unless both are listed by their
  own paths. Elsewhere the patterns' order, or one glob's path order, stands.
  The plugin also holds a migration tool's names to that tool's order.

  Every `.sql` file of the workspace has to be run by some entry or named in
  some entry's `exclude`, also queries, seeds and test data far from the
  migrations; `node_modules`, `.git` and `.kb` do not count, but Git-ignored
  files do: exclude a build folder that holds `.sql` files. An `exclude` in one
  entry accounts for files anywhere, so keep it narrow. Only files ending in
  `.sql` (any letter case) are seen. While one is neither, every SQL proof is
  refused: Kibi cannot tell migrations from other SQL, and a schema built
  without a migration is another schema. The refusal lists such files as
  patterns, with how many files each matches and one of them. Look at the files:
  each pattern goes in `files` of the entry for its database, or in an `exclude`
  if those files never run, as down migrations (`"**/*.down.sql"`). An entry is
  one database. A folder per migration is written `"prisma/migrations/*/*.sql"`.
  A pattern of the entry that matches no file, and a linked folder or a dangling
  link that a pattern meets, refuse the read; so does a dangling `.sql` link
  that no `exclude` names. A linked folder with no migration behind it is named
  in `exclude`. A table outside `public` is named with its schema (`auth.users`,
  `auth.users.email`), and a name that holds a dot, space, comma, parenthesis,
  quote or `->` is written in quotes. Without the plugin, or with plugin files
  this Kibi release did not qualify, the read is refused and nothing is
  imported. MySQL is refused. So are migrations that do not run, take over 300
  seconds or leave no table. A receipt goes stale when a migration, the entry or
  the plugin changes, also one Git does not see; a changed plugin is refused. A
  checkout without the SQL plugin installed shows SQL receipts as stale.

  What the members mean: a column is `nullable` when neither it nor its domain
  is declared `NOT NULL` (a primary key and an identity column are), so a
  `CHECK (c IS NOT NULL)` leaves it nullable. A foreign key is listed even where
  its triggers are disabled. A partition is a table of its own, unquoted names
  fold to lower case, and `table: "user*"` also matches `user_data.x` of another
  schema, because `*` crosses the dot. SQLite differs in two things: a primary
  key may hold null unless it is the row id, is declared `NOT NULL` or belongs
  to a `STRICT` or `WITHOUT ROWID` table, and names keep the case they were
  declared in. The database runs today: migrations that build names or rows from
  `now()` or `random()` build another schema on another day, and neither the
  read nor its receipt notices.
- **Middleware names.** `names_from` modules name middleware by the export it
  is, or by the export that makes it: a zero-argument factory such as
  `requireAuthentication()` that returns a fresh function per route is
  called once at read time and its result is recognised by its source text,
  so routes guarded by `requireAuthentication()` list `requireAuthentication`.
  Async functions, generators and classes are never called. Without
  `names_from` a middleware is its function's name, or `(anonymous)`.
- **Python.** The references reader parses `.py` files with Python's `ast`
  and runs none of them. Names the file imports are followed: `import
  subprocess as sp`, `from subprocess import Popen` and `from os import
  getenv as g` read as `subprocess`, `subprocess.Popen` and `os.getenv`.
  `env` reads `os.getenv`, `os.environ[...]`, `os.environ.get`,
  `setdefault` and `pop`, and `"X" in os.environ`. `calls` lists each call
  as written and, through an alias, under what it names too (`sp.call` and
  `subprocess.call`); an imported function used as a value
  (`f = sp.check_output`, `fn=Popen`) is listed as called. `imports` lists
  `import a.b` as `a` and `a.b`, and `from urllib import request` as
  `urllib` and `urllib.request`. `posix` and `nt` are the modules `os`
  re-exports, so a name through them is listed as the `os` name too:
  `posix.system("x")` and `from posix import system` are the call
  `os.system` (as well as `posix.system`) for `calls` and `string_args`,
  and `import posix` is listed as `os` and `posix` by `imports`. The whole environment handed on, copied or
  iterated (`os.environ.copy()`, `dict(os.environ)`, `**os.environ`,
  `env=os.environ`), a getter or the `os` module used as a value, a name
  computed at run time, `getattr` or `vars` on an imported module, `exec`, `eval`,
  `compile`, `__import__` and `importlib.import_module` (which `imports`
  lists when the name is a literal), `pkgutil.resolve_name`, `runpy`,
  `importlib.util` and `importlib.machinery`, `sys.modules`,
  `os.path.expandvars`, and a star import (from `os` for `env`, any for
  `calls`) fail the read with their place. `posix.environ` and `nt.environ`
  read like `os.environ`. A module reached through another name also fails
  the read, because Kibi does not follow what another module binds: `os`,
  `sys`, `subprocess` and the like as an attribute of an imported module
  (`shutil.os.getenv`, `path.os`, `dotenv.main.os`) or imported from one
  (`from .main import os`, which `imports` refuses too), a private name of
  a module (`from tempfile import _os`, `threading._os.popen`, refused by
  `imports` too; the private names of `os` and `sys` themselves, such as
  `os._exit`, are read as written), `environ` or
  `getenv` on any imported name other than `os` (`from .main import o;
  o.environ`, and a framework's `request.environ` alike), a module's
  namespace (`os.__dict__`, `f.__globals__`, `globals()`, `locals()`,
  `vars()` and `vars(module)`, so `getattr(tempfile, "_os")`,
  `vars(tempfile)["_os"]` and `tempfile.__dict__["_os"]` are refused by
  `imports` too), and an imported module handed on: a module used as a
  value rather than called or read through (`_t = tempfile`, `f(shutil)`,
  `return tf`, `[tempfile][0]`, `p = os.path`), and a name imported from a
  project or third-party module assigned to another name (`x = h`, since
  `h` may be a module), fail `imports`, `calls` and `env`. A standard
  module's member is checked to be a module by importing that standard
  module; a class or function used as a value (`@dataclass`,
  `isinstance(x, Path)`) is read. For
  `calls`, a name imported from a project or third-party module that is, or
  is used through, a name of an `os`, `subprocess` or `sys` function
  (`from .cli import Popen`, `from .main import o; o.system()`) fails the
  read, since it may be that function re-exported; a re-export under an
  unrelated name is not detected. For `env` and `calls`, any use of
  `ctypes` or `cffi` (`ctypes.CDLL(None).getenv(b"X")`, `ffi.dlopen`) fails
  the read: a function of a native library it loads can read the
  environment or run a program.
- **SWI-Prolog.** The references reader and the `prolog` reader read a
  `.pl` or `.plt` file term by term with SWI-Prolog and run none of it: no
  directive, `initialization/1` or clause of the project executes. The file's
  own `op/3` directives, its module export list, the export lists of project
  modules it loads and the SWI-Prolog libraries it loads give the operators
  it is read with. `imports` lists each loaded file as written
  (`library(lists)`, `helpers`, `foreign(fastmath)`) from `use_module`,
  `ensure_loaded`, `consult`, `reexport`, `load_files`, `include`,
  `use_foreign_library`, `autoload` and `:- [...]`, in directives and in
  clause bodies, with string paths written as atoms (`library("utf8")` is
  `library(utf8)`), plus `library(L)` for each predicate the files call that
  SWI-Prolog would autoload from `L` (`maplist/2` is `library(apply)`)
  because no library or project module they load gives it.
  `calls` lists `Name/Arity` (`Module:Name/Arity` when qualified) of every
  goal in clause bodies and directives, walking control constructs, grammar
  rules (a non-terminal `n//0` is the call `n/2`), lambdas and the arguments
  of meta-predicates (the files' own `meta_predicate` declarations, those of
  the project modules they load and SWI-Prolog's), `apply/2` as the goal it
  calls, the arguments of `~@` in `format/2,3`, `debug/3`,
  `ansi_format/3`, `sformat/2,3`, `print_message(_, format(...))` and
  message lines (`print_message_lines(_, _, ['~@'-[Goal]])`, and the list
  elements of `prolog:message//1` rules and of any grammar rule whose
  element is such a line), a `{Goal}` grammar body handed to `phrase/2,3` or
  `call_dcg/3`, the goal lists of `first_solution/3` and
  `concurrent/3`, and the body of a clause
  asserted from a literal term (`assertz((s(V) :- getenv('X', V)))`). `env`
  reads `getenv/2`; `string_args` the first argument of
  calls to `callee` (`format` or `format/2`); `thrown` the error of
  `throw(error(type_error(...), _))` (`type_error`), the functor of any other
  thrown term, and the `library(error)` helpers such as `domain_error/2`,
  while a rethrow of the ball `catch/3` caught is not a new error. A
  variable called as a goal or closure (`call(Goal)`, `maplist(G, L)`), a
  goal qualified by a variable module, a clause asserted from a variable,
  conditional compilation (`:- if(...)`), a `term_expansion` or
  `goal_expansion` clause (asserted ones too) in the files or in a project
  file they load, since expansion can produce any clause, an `include` of a
  file that is not among `files`, a `consult`, `ensure_loaded`,
  `load_files` or `:- [...]` of a file without a module header that is not
  among `files` (its clauses join the loading module), a format string Kibi
  cannot read whose arguments could be goals, message lines Kibi cannot
  see to their end (a variable list or element, or in a `prolog:message//1`
  rule a format that is not written out), and any other module-sensitive
  (`:`) meta argument that is not a clause, predicate, file or operator spec
  or `[]` (`prolog_listen/2`, `on_signal/3`) fail the read with their place.
  An include or load through a project alias (`bson(include/common)`)
  resolves only through the `file_search_path/2` declarations of the files
  read: a fact or clause for `file_search_path/2` (with `user:` or not) or a
  directive that asserts one, where Kibi evaluates
  `prolog_load_context(directory, D)` (the declaring file's directory),
  `directory_file_path/3` and `atom_concat/3` on known atoms, and the
  directory is absolute or `Alias(Sub)` of another alias the files declare.
  The alias resolves when those directories hold exactly one existing file
  for the aliased path. A file that only ends with the aliased path (a
  vendored copy, while the real target sits under `node_modules/` or
  outside the project) is never taken for it. No declaration among the
  files, one Kibi cannot evaluate (a relative directory, which depends on
  the working directory at run time, or one computed otherwise), one that
  goes through an alias SWI-Prolog defines (`library`, `pack`), or several
  matching files fail the read with its place. The refusal of an include
  names a file to add to `files` only when it is the file the declarations
  resolve to; one under `node_modules`, `.git` or `.kb` or outside the
  project is named as out of reach.
- **Go, Java, C# and Rust.** The references reader hands these files to
  `@getkibi/plugin-treesitter`, which parses them in its bounded workers and
  compiles or runs nothing. Activate it for proofs in `package.json`:
  `{"package": "@getkibi/plugin-treesitter", "capabilities":
  {"kibi.reference-extractor.v1": {"mode": "augment"},
  "kibi.symbol-extractor.v2": {"mode": "augment"}}}`, with the package and
  the language's grammar pack (`@getkibi/lang-go`, `@getkibi/lang-java`,
  `@getkibi/lang-csharp` or `@getkibi/lang-rust`) in `devDependencies`; a missing
  pack refuses the read with its install line. A project without a `package.json` creates one that only
  holds this list. Proofs use the plugin only when its installed files match
  the release-qualified closure Kibi ships, so a modified or unqualified
  provider is never imported. Without it the read is refused with what to
  install, and `kibi init`, `kibi doctor` and `kb_plan_bootstrap` suggest it
  when such sources are tracked. Members are written as the code names them:
  `imports` lists Go import paths, Java imports (`java.util.*` for a
  wildcard), C# `using` targets and Rust `use` paths expanded from their
  groups (`std::io`, `std::io::Write`) plus `extern crate` names. `calls`
  lists `os.Getenv`, `System.out.println` (Java method references such as
  `System.out::println` too), `Console.WriteLine` and `std::env::var`; a
  method called on an expression Kibi cannot name, such as the result of
  another call, is `*.name` (`*.toList`). `env` reads `os.Getenv` and
  `os.LookupEnv`, `System.getenv("X")`,
  `Environment.GetEnvironmentVariable("X")`, and Rust's `env::var`,
  `env::var_os`, `env!` and `option_env!` (and Go's `syscall` and
  `golang.org/x/sys/unix` and `windows` getters). `string_args` reads the first
  argument of calls to `callee`. `thrown` lists the type of Go
  `panic(&ConfigError{})` (or the factory of `panic(errors.New(...))`) and of
  Java and C# `throw new X()`; a rethrow of the caught exception is not a new
  error. `property` reads keyed Go composite literals and C# object
  object, indexer and collection initializers (`new Options { Mode =
  "strict" }`, `{ ["Mode"] = "strict" }`, `{ { "Mode", "strict" } }`); Java
  and Rust have none. Names the file gives itself are followed: Go import
  aliases (`o "os"`), Java single static imports (`import static
  java.lang.System.getenv`), C# `using static System.Environment` and `using
  E = System.Environment`, and Rust `use` bindings (`use std::env::var as
  getvar`) read as the canonical name, and the fully qualified forms match
  too, so `calls` can list both `env::var` and `std::env::var`. Rust paths
  resolve through the `use`, `mod` and `extern crate` items in their scope:
  a path whose root the scope does not bind (`env::var` with no `use
  std::env`, or under a function-local `mod env`) is not the standard
  library, while `mod m { pub use std::env; }` then `m::env::var`,
  `self::env`, `extern crate std as s` and `use Command as C` (also for
  `string_args` with `callee: Command::new`) are followed. Calls on Java's
  `java.lang` types and C#'s `System` types are also listed under their long
  spelling (`java.lang.System.getenv`, `System.Console.WriteLine`), so a
  "never calls" claim holds whichever spelling it uses. C# `imports` also
  holds the project's `global using` lines from any tracked `.cs` file, the
  `<Using Include>` items of `.csproj`/`.props` files and the usings
  `ImplicitUsings` adds, and `global::` prefixes are dropped. A Go
  identifier that shadows a package the file does not import (a local `os`)
  is not that package, and neither is a local `os` in a block, parameter,
  closure, `range` or type switch of a file that imports it; a package
  imported as `os` that is not the standard library's is listed by its
  path (`"github.com/joho/godotenv".Getenv`). A Go method on a value is
  `*.Method`, and also the package's (`logrus.Error`) when its receiver
  visibly comes from that package (`logrus.StandardLogger().Error`, `l :=
  logrus.New()`, a parameter or struct field of that type), so a never-call
  claim on the package does not pass over its logger. A Go qualifier that
  is no import (a package-level logger of another file) or a call result
  (`logger().Error`) has an unknown type (`*.Error`), and a method value
  (`g := l.Error`) is listed like a call. A Java receiver is
  named by its declared type, cast or `new` (`Runtime r; r.exit()` and
  `((System) null).getenv` are `Runtime.exit` and `System.getenv`), and
  `import other.System` or a `System` class in the file shadows
  `java.lang.System`; a call on an imported type is also listed under its
  import (`java.io.File.delete`). A Java `System` that a supertype or a
  static import may name is unknown, and a method the class declares
  shadows a static import. Since another file of the package may declare
  its own `System` or `Runtime`, a call on a bare one also gets a row that
  Kibi drops only after finding no such type in the `.java` files of the
  file's folder; a bare Rust standard macro likewise gets a row that Kibi
  drops only after finding no `macro_rules!` of that name (nor `#[macro_use]
  extern crate`) in the crate. For Go `env`, a name the file uses but does
  not declare gets a row that Kibi drops only when no other file of the
  package (its test files only for a test file) can read the environment
  or none names it, and every import other than `os`, `syscall`, x/sys and
  cgo gets a row that Kibi drops only when the path is no package of the
  project, or that package cannot read the environment: a package of the
  project is a relative path, a path under the module path of any `go.mod`
  in the project or under a local `replace`, or, with no `go.mod`, a folder
  of that path above the file; it can read the environment when one of its
  files (not its tests) spells a getter, cgo or `//go:linkname`, or imports
  a package of the project that can. So `config.Get("X")` over a package
  that wraps `os.Getenv`, `var Get = os.Getenv` there, or a package-level
  value it reads at init is refused; third-party packages are not followed.
  A C# bare call is listed under a type only when the
  file declares the method, or one `using static` System type has it; `@`
  verbatim identifiers are read without the `@`. A C# member access on a
  local, parameter, field or property named like a System type
  (`Environment`), on a type parameter (`class C<Environment>`, `void
  M<Environment>()`), on a pattern, `out`, deconstruction or query variable
  declared in the same member (anywhere in the file for top-level
  statements), or on a type the file declares, is on a value of unknown
  type (`*.Exit`), and so is a method group on an expression Kibi cannot
  name (`Process.GetCurrentProcess().Kill`, `new Process().Kill`,
  `ps[0].Kill` are `*.Kill`). Rust paths are read without comments between segments,
  and a plain `type` alias is followed. A function or method used as a value
  (`logf := logrus.Error`, `apply(logrus.Error)`, a C# method group, also
  cast or in a conditional, a Rust
  path such as `env::var` passed on) is listed in `calls`.
  Rust `#[cfg(...)]` items are read as if every build compiled them
  (`#[cfg(test)]` items are skipped): a name that gated items bind in
  several ways (`#[cfg(unix)] use std::process as p;` next to
  `#[cfg(not(unix))] use mycrate::process as p;`) resolves to each of
  them, a gated binding may also leave the outer scope's binding in force,
  and a `cfg_attr` counts as the attributes it applies (`derive(Debug)` is
  read as usual, `tokio::main` refuses `calls`). `excludes` and
  `subset_of` then hold in every build; `includes` and `eq` may count a
  member only some builds compile, as they do for a call in an `if`.
  A name computed at run time (`os.Getenv(name)`), the whole environment
  (`os.Environ()`, `System.getenv()`, `os.ExpandEnv`,
  `Environment.ExpandEnvironmentVariables`), a getter handed on as a value
  (`g := os.Getenv`, `System::getenv`, `let f = env::var`), a Go dot import,
  a Java static wildcard or a Rust glob import that could bring a getter or
  call into scope, a call with no static name (`fs[0]()`, `<T as Tr>::m()`),
  reflection (Go `reflect` calls such as `MethodByName` and `plugin.Open`,
  Java `Class.forName` and `Method.invoke`, also fully qualified, C#
  `Type.GetType`, `Assembly.Load` and `CreateInstance`), C# `dynamic`
  anywhere (for `calls` and `env` alike, since a reflective call can read
  the environment), a C# `#if` block, a Rust `cfg_attr` whose attributes
  cannot be split, for Rust `thrown` any macro
  invocation (`println!` included), for Rust `calls` a macro other than a
  standard one or a known crate's formatting macro, also nested in one (the
  calls in a standard macro's arguments are read: `println!("{}", f())`
  lists `f`), and for both an attribute macro (`#[tokio::main]`) or derive
  outside the standard library, for Rust `env`
  a macro whose arguments mention an environment getter
  (`eprintln!("{}", env::var("X")?)`), and for `string_args` a macro whose
  arguments mention the callee fail the read with their place. So do, since
  the call may be a claimed callee or a getter under a name the file does
  not show: Go cgo (`import "C"`), `//go:linkname` and any `Environ()`
  method (`exec.Cmd.Environ`) for `env`; a Java method named like a JDK
  callee (`getenv`, `exit`, `halt`, `exec`, `load`, `loadLibrary`) on a
  receiver of unknown type (`Runtime.getRuntime()` is known, a `var` local
  or an inherited field is not), for `calls` and, for `getenv`, `env`; a C#
  bare call the file cannot place (a base type's, or one of a `using
  static` in this file or a project-wide one such as `global using static
  System.Environment` or `<Using Include="System.Environment"
  Static="true" />`) for `calls`, an environment getter's name it cannot
  place (bare, as a method group, or on a project-wide alias) for `env`; a
  Rust getter's name on a path that cannot be followed (`crate::`,
  `super::` out of the file, a module file, another crate's `var`) for
  `env` and `calls`; and for Rust `env`, `imports` and `string_args` any
  macro other than a standard one or a known crate's formatting macro
  (`anyhow!`, `log::info!`), such as the file's own `macro_rules!` or
  `include!`, an `env!` nested in another macro, or (for `env` and
  `string_args`) any attribute or derive macro outside the standard library
  (clap's `#[arg(env = "X")]`, `#[derive(FromEnv)]`); a Rust glob of a
  project module or another crate (`use inner::*`) for a bare getter name
  and the standard macros; and a Rust alias Kibi cannot follow or a
  qualified-self callee (`<T>::new`) for `string_args`. A file that does not parse is refused with its line.
- **PHP, C, Bash and Terraform/HCL.** These go through the same plugin and
  need their packs (`@getkibi/lang-php`, `@getkibi/lang-c`, `@getkibi/lang-bash`,
  `@getkibi/lang-hcl`). Files are matched by extension: `.php`; `.c` and `.h`
  (a header is read as C); `.sh` and `.bash`; `.tf` and `.hcl`.
  - *PHP* reads every extract; `property` reads literal array keys
    (`'acl' => 'private'`), named arguments, property and constant defaults,
    enum case values, `define()` and
    writes such as `$config['acl'] = 'private'`; a promoted constructor
    parameter holds what each `new` passes, so it refuses. Numbers are compared by
    value (`0x10` is `16`). In a merge the last literal value wins, and an
    operand Kibi cannot read after it refuses; a duplicate key, `compact()`,
    `array_combine`, `array_fill_keys`, `array_flip`, a negative implicit
    key, and a write through a reference (also a reference element or
    destructuring `['acl' => &$a]`, a slot passed to a constructor or any
    function that is not a by-value builtin), `unset`, `foreach` by
    reference, `++`, `ReflectionProperty::setValue`, `ArrayObject::offsetSet`
    and a second `define()` of a name refuse. Class
    names resolve through the namespace and `use` imports (group uses too,
    each from the line it appears on) and are listed in full
    (`App\Mail\Mailer::send`, `*.send` for an unknown receiver); function
    names are listed in lower case, and `die` and `exit` are both listed for
    either. PHP
    names ignore letter case, so `excludes` refuses a member that differs
    from an excluded item only in case. An unqualified call inside a
    namespace may reach the namespace's own function, so it is refused
    unless no project file that opens PHP code (any extension, dot folders
    and `vendor` included) declares that function there. `env` reads `getenv`,
    `apache_getenv`, `env()`, `Env::get` and
    `filter_input(INPUT_ENV|INPUT_SERVER, ...)`, and literal subscripts of
    `$_ENV` and `$_SERVER`; a call on a class that may extend
    `Illuminate\Support\Env` is refused while a project or `vendor` file
    names that class (group uses too), and so is one on `new static` or on
    a trait's `$this`. Callables handed to `array_map`, `call_user_func` and the like
    are followed; a caught exception passed on as an argument is not a
    callable when it goes to a PHP exception's constructor or a by-value builtin
    (`error_log`, `get_class`); any other function or method may replace
    it through a reference, and so may an `include` in the catch body, so
    the read refuses. Only a builtin's `callback:` named argument is a
    callable. A dynamic call, `eval`, `create_function`, a string
    `assert`, a getter's name in a string, `$$name`, `$GLOBALS`,
    `get_defined_vars()`, Reflection and its `invoke`-like methods (on
    any object), `class_alias`, `FILTER_CALLBACK`, `PDO::FETCH_FUNC`, a
    SOAP `addFunction`, a `new` of a computed class with arguments, an
    include through a stream wrapper (`data://`, `phar://`), a caught
    exception whose variable may be replaced (`&$e`, `extract`, `$$`), and
    an environment getter called on an object Kibi cannot name in a file
    that names `Env` refuse, and so do a `*.m` member, a named first
    argument and a first-class callable of the callee (`exec(...)`) for
    `string_args`. In a closure that the file rebinds (`->call`, `bindTo`,
    `Closure::bind`), `self` and `parent` are unknown. Backticks are listed
    as `shell_exec`. For `property`, a slot of the key passed to a
    function or method other than a by-value builtin (it may take it by
    reference), a `foreach` that writes the key, a regex named group of
    the key, and an array rewrite (`str_replace`, `array_map`,
    `array_change_key_case` and the like) in a file that names the key
    refuse. Strings are bytes read as UTF-8 (`"\xc3\xa9"` is `é`); a float
    joined into a string refuses, since PHP writes it with its own
    precision.
  - *C* reads `env`, `imports`, `calls`, `string_args` and `property` (the
    designated fields of an initializer, `.field = value`, GNU `field:`
    labels too; a field set twice refuses); C has no thrown errors.
    Only initializers are read: a later `cfg.field = value` is not, and a
    value is read as written, not converted to the field's type (a
    bit-field or a narrower integer may hold another value). An
    initializer written in a macro (`TLS_DEFAULTS`), a union in the file or
    an included header, and an array designator that is not a number
    refuse; an array of designated structs is read. Numbers
    are compared by value (`0x10`, `1'000` and `16u` are `16`), and a
    character constant refuses. Digraphs are read; trigraphs, a line
    splice inside an identifier and a backslash followed by blanks refuse.
    Macros the file defines are expanded, respecting `#undef`, and the names
    in a macro's body are listed; a header guard with a body is a macro. A
    function-like macro expands only where `(` follows it; elsewhere its
    name is the function of that name. A macro defined or undefined under
    a condition, `#pragma push_macro` or `redefine_extname` (also through
    `_Pragma`), one that uses `#` or `##`, and an `#if` block that adds
    members refuse; a macro whose body is a literal does not. `#include`,
    `#import` and `#include_next` are read. An include may bring macros or
    function pointers, so it is refused unless the header (a quoted one
    next to the file, an angle one when any project file has that path)
    defines no macro the file uses, other than upper-case ones whose body
    calls nothing (pure builtins such as `__builtin_expect` aside), pastes
    nothing and names only their parameters, keywords and other such
    macros (one that ends with a name it does not define, such as
    `#define HASH SHA256`, counts where the file calls it), and no
    function pointer it calls (in any spelling, a
    function-type `typedef` too), and holds no `asm`, `alias`, `weakref`,
    `__REDIRECT`, `typeof` or symbol-renaming pragma. A call through a
    variable, a function pointer or a struct field (`ops->exec`),
    `environ`, a call to an unknown function whose name looks like an
    environment getter, a `/proc/.../environ` path, a three-parameter
    `main` or constructor (K&R and macro-written ones too), inline `asm`,
    a function declared inside a block, a getter handed on as a value, a
    string with an embedded `\0`, a positional struct initializer and a
    field set twice (also through a nested designator) refuse. Code in an
    included file (a header's `static inline` function, an `#include`d
    `.c` file) is that file's: list it in `files` too.
  - *Bash* reads `env`, `imports` (`source` and `.`, with the
    `$(dirname "$0")` script-folder idioms resolved, also through a
    variable set once at the top, `DIR="$(cd "$(dirname "$0")" && pwd)"`),
    `calls` and
    `string_args`. A variable the script expands but never sets is an
    environment read, and so are `~` (`HOME`), `test -v NAME` and
    arithmetic in an array index; one it sets only on some paths, or in an
    assignment with a redirection or in a background job, is refused as a
    read the environment may supply. Commands run through `sudo`, `env`,
    `timeout` and similar wrappers are followed; a runner whose command
    Kibi cannot name refuses, and so do the first arguments `xargs` and
    `find -exec ... {}` supply. `eval`, `sh -c`, a shell reading its
    script from input or `/dev/stdin`, `trap` code, `alias`,
    any mention of `BASH_ALIASES`, `BASH_CMDS` or `BASH_ARGV0`, a prompt
    variable set to anything but plain text, `${x@P}`, a command name Kibi
    cannot read (`$cmd`, `"${cmds[0]}"`), arithmetic on a value that is
    not certainly a number (a value such as `a[$(rm -rf x)]` runs code), a
    quoted subscript holding `$(...)`, `coproc`, a `/proc` environment
    path in any form (a glob, a variable, `cd /proc/self`),
    BSD `ps e`, a word splice across lines, a here-document whose end line
    has trailing blanks, and a `source` of a computed path (for `env`)
    refuse, and so does a backtick or `$[ ]` in an unquoted
    here-document. A `source` relative to `$0` resolves to the script's
    folder, and is refused when another project script may source this
    one (by name, a computed path or a glob: `$0` then names that script)
    or after the script changes directory. Commands a sourced file runs
    are that file's, as with a C include: list it in `files` too (an
    alias or function it defines is read there). Code handed to another
    interpreter (`python -c`, `awk`, `sed e`) is not read, except that an
    `env` read refuses when the script holds text that reads the
    environment anywhere (`ENVIRON`, `os.environ`, `%ENV`, `ENV[...]`,
    `getenv(`, jq's `env`), or hands an interpreter a program from a
    variable. `unset` of a name some function declares `local` (or
    `declare`s), `local -I` and `shopt localvar_inherit` refuse for `env`.
  - *Terraform/HCL* reads `property` only: the literal values of an
    attribute or object key anywhere in the file (strings with their
    blanks, numbers as exact decimals, bools, `null`, tuples, plain
    heredocs with their line ends). Keys are compared after Unicode NFC,
    as Terraform does, identifiers included. A value that needs evaluation
    (variables, functions, templates), a computed key (one with `~` strip
    markers or that NFC may compose with an interpolation too), a
    duplicate key (also of an object holding it, where the later one
    wins), a `for` object, `jsondecode` and similar functions, a
    value evaluation may drop (a conditional branch, an indexed or
    selected collection, a `for` body, a splat, a `coalesce` or `try`
    argument, an operand of `==`, `!`, `&&` and other operators, a
    template `%{ if }` or `%{ for }`), a `merge` whose later argument Kibi cannot read or may
    replace the key's top-level object, a list expanded into `merge(...)`,
    a typed variable `default` (or `optional` default) the type converts,
    a decomposed (non-NFC) attribute name in a type,
    a number longer than Terraform's 512-bit precision, and a Terragrunt
    `include` block refuse, and
    so does any Terraform `override.tf`, `*_override.tf` or `.tofu` file in
    the same folder, whether or not the read includes it, since it may
    replace the value, and a `terragrunt.hcl` there with a `generate` or
    `include` block, which may write one. Values are read as written: a
    block that `count`, `for_each` or `dynamic` may create zero or many
    times still shows its values. A folder Kibi cannot list refuses for the same
    reason. A computed key is allowed only in the `for_each` of a block
    that takes one (`resource`, `data`, `module`, `dynamic`, `import`,
    `provider`, `ephemeral`), where keys name instances.
- **Importing the app.** The `routes`, `validator` and drizzle readers import
  the module, so it must load without side effects (no `listen`, no database
  connection at import). Export a factory or a wrapper when the app needs
  dependencies.

Every reader is exact or refuses: a member Kibi cannot read statically
(`process.env[name]`, a dynamic `import()`, an `ALTER TABLE` form it does not
know, a router mounted on a pattern) fails the read and names the file and
line, so a set claim is never decided over a set Kibi only partly saw.

The test leaves no certificate (or `sourceCertificate({testId})` from
`@getkibi/cli/proof-certificates`): Kibi reads the source at ingest and stores
its own read as the certificate. What the set fact means depends on its
property and operator:

| Fact | The source must |
| --- | --- |
| operator `eq`, `includes`, `subset_of` or `excludes` | have exactly, at least, only, or none of the members |
| property `required_fields` | have each member as a required, non-null field of every selected table or object; a bare name (`id`) applies to every table, including tables added later, while `table.field` names one table. Only `eq` and `includes` |
| property `nullable_fields` | have each member nullable. Only `eq` and `includes` |
| property `middleware` | run the members (by the operator) before every selected route |

The `references` reader's members are names, so for it Kibi matches them by
segment (`.`, `/`, `::`) in the direction that can never prove a claim the
code does not hold:

- `excludes` fails on every member that is, or may be, an excluded item: the
  item itself, a member under it (`java.sql` excludes `java.sql.Connection`;
  `github.com/labstack/echo/v4` excludes `github.com/labstack/echo/v4/middleware`),
  a member under the prefix of an item ending in `*` (`java.sql.*`, `os.*`),
  a wildcard import that may bring the item in (`java.sql.*` for
  `java.sql.Connection`), a shorter name the item ends with (`File.delete`
  for `java.io.File.delete`), a longer name ending in the item at a segment
  boundary (`checkNotNull` excludes `Preconditions.checkNotNull`), and a call
  on a receiver Kibi cannot name (`*.delete` may be `java.io.File.delete`).
  The last four are refused with
  the member, the item it may be and the files read: Kibi cannot decide the
  claim for them.
- `includes` holds only on a member that certainly is the item: the item, a
  member under `X.*`, or a member ending in `.m` for `*.m`. A `*.m` never
  satisfies `X.m`, and `java.sql.Connection` does not satisfy `java.sql`.
- `subset_of` allows a member only when it certainly is an allowed item, so
  `os/exec` is not allowed by `os` (write `os/*` for anything under it), and
  `*.m` only by `*.m` itself.
- `eq` compares spellings, as for every other reader.

PHP function and class names ignore letter case, so for a PHP read
`excludes` also refuses a member that matches an excluded item only when
letter case is ignored (`Exec` for `exec`). `includes`, `subset_of` and
`eq` stay exact.

A references read decides a claim only for the files it reads. A proof is
rejected when a symbol the test covers (`covered_by`) or a symbol that
implements the claim's requirement lies in a file outside `files` (after
`ignore`), naming the symbol and its file: a refused file cannot be dropped
from `files` to prove a claim about it on other code. A claim whose subject
key or claim text names a project file (`src/match.c`, a file name such as
`utils.sh` that Kibi finds in the project, a path with a repository prefix
such as `fzy/src/match.c`, another letter case, a slashed name without its
extension such as `src/match`, or a quoted path with spaces) is also rejected
when none of the files read is that file, so a claim about one file cannot be decided on
another. A `string_args` read
whose `callee` is an environment getter (`os.Getenv`, `os.getenv`,
`System.getenv`, `env::var`, `env::var_os`,
`Environment.GetEnvironmentVariable`, `getenv/2` and the like) sees only that
getter's first arguments, so it cannot decide an `eq`, `subset_of` or
`excludes` claim about what the code reads; Kibi refuses it and names
`extract: env`, which reads every getter.

`kibi prove` counts a test whose run passed but whose certificate or claim
binding Kibi rejected as `refused`, not `passed`. A derived binding on a
receipt whose `verification_scope` is not `end_to_end` says that the claim
stays unproved until the requirement is tested end to end, and
`kibi proof explain` lists each claim's bindings and rejections, and why a
derived claim is not yet proved, whatever the requirement's proof status;
signoff shows the same rejections.

The receipt's binding covers what the read depends on: each file it parses,
the list of files a glob matches, and the modules a drizzle schema, route
table or validator imports (through relative imports, tsconfig `paths`
including those inherited through `extends`, and workspace packages linked
into `node_modules`). Change any of them and the receipt is stale. A claim a
source proof derives is bound with scope `source`, so coverage and signoff
show that the proof rests on project files Kibi read.

A rule about what a set of files never does ("files under `src/ui/` never
import `x`") needs no `implements` link. When a passing source proof proves
every applicable claim, the production-symbol stage of the proof ladder passes
with `scope: source_proof` and lists the proving tests in `sourceProofTests`,
because the files the proof reads are what the rule constrains. Do not link one
of those files to the requirement: that would claim the one file implements
the rule. See [Production symbols](./proof-ladder.md#8-production-symbols).

The certificate builders (`sourceCertificate`, `readProjectSource`) are in
`@getkibi/cli/proof-certificates` from @getkibi/cli 2.33.0; a project that pins an
older @getkibi/cli has to upgrade before its tests can import them.

Sources also feed the other kinds. An arithmetic or smt `value_source` entry
`{source: {...}, measure: count}` counts the members ("at most 40 routes"),
and a rule domain `{source: {...}}` ranges a predicate over the members
("every route Kibi reads is guarded"); `readProjectSource` in
`@getkibi/cli/proof-certificates` gives the test the same members. A rule
predicate whose function is a test harness that drives the code (it calls
the handler for each role) says so with `harness_for: [SYM-...]`; its
claims are bound with scope `harness`.

The semantic advisor models these statements for you: "Every route under
/api must use requireAuth" (middleware, includes), "Every table must have id
and created_at" or "Every table in schema.ts must have a required org_id
column" (required_fields), "The deleted_at column of organizations must be
nullable" (nullable_fields), "Every environment variable the app reads must
be one of A, B or C" (subset_of), "The web app must never import node:fs" or
"... @supabase/supabase-js" (imports, excludes), "The top-level keys of
scenarios.json must be exactly groups and scenarios" (eq), and "The server
must expose at least 30 routes under /api/orgs" (count). A field claim needs
a schema word (table, object, schema, row, record, model, entity, type,
payload, DTO, or field, column or property next to the names): "Every
organization must have an owner" is about membership and stays a behavioural
claim. `kb_model` in requirement mode writes the same set facts when you pass
`operator` (`eq`, `includes`, `subset_of`, `excludes`) and a list `value`.

### Temporal claims on state machines

A state_machine set fact can name `reachable_pairs` (`from->to` pairs joined
by a path of one or more transitions) and `required_waypoints`
(`from->to via state`: the target is reachable and every path to it passes
through the state), and any machine projection can use `includes`,
`subset_of` or `excludes`. "A cancelled invoice can never become paid" is a
`reachable_pairs` fact with `excludes` (and "A member can never become
owner", with no machine named, one on subject `workflow`); "Every path from draft to paid must
pass through approved" is a `required_waypoints` fact. A failure names the
path or the state:

```
rejected: a path from draft reaches paid without passing through approved
```

### What `proved` covers

A requirement is **proved** when it is tested end to end and every applicable
claim (every normative claim of its inventory; nonlogical context spans are
not claims) has a derived, code-scope binding from a fresh, re-checked
certificate. Coverage reports `claimSummary` per requirement (applicable,
proved, attested, tested and unresolved claims), lists `unprovedClaims`, and
`kibi proof explain` shows each claim with its bindings. A requirement whose
claims are only partly proved is tested, and the table and the HTML report
show `n/m claims proved`. A claim that is not yet modeled keeps the
requirement below proved until it is.

`arithmetic` and `smt` certificates pay off only when the requirement rests on
typed numeric facts (bounds, limits, counts). For an enumerable domain use
`exhaustive` or `typecheck`; for decisions, lifecycles and formats use
`rule`, `state_machine` or `regex`; for routes, schemas, configuration and
the references the code makes use `source`.

Kibi never takes a certificate's word for it. At ingest it re-checks the
certificate (every member listed once and passed; the arithmetic decided by
the same interval reasoning as contradiction checks; the solver re-run), and
it checks the workspace. For an exhaustive proof Kibi loads the
`domain_source` symbol's export itself (with bun when it is on `PATH`, else
node with type stripping) and needs the certificate to cover exactly its
members (or, for non-primitive members, as many of them), so a hand-listed
subset is rejected; the proof file must also import the symbol. A typecheck
witness must import the domain and be the file in the workspace (its sha256),
and Kibi compiles it itself with the workspace's TypeScript under fixed strict
options, so a test cannot report a pass the compiler would not give. Imports
resolve the way the nearest `tsconfig.json` says (`module`,
`moduleResolution`, `paths`, ...), and the declaration files that tsconfig
includes (a `reset.d.ts`, for example) are part of the witness program;
without one, NodeNext. When the test's own compile failed, the rejection adds
the first error Kibi's compile of the witness reports, or that Kibi's compile
accepts it. TypeScript 7 ships
without the compiler API, so Kibi falls back to an older `typescript` further
up the workspace and otherwise asks for `typescript@6` as a dev dependency. A
contract without `proves` rests on the witness alone, so the witness must also
contain an exhaustiveness check, a `never` type or a `satisfies` map, read
from its syntax (the word in a comment does not count). With `proves`, Kibi
checks each claim with a witness it writes itself, and a rejection names the
fields that are missing, optional or nullable. Arithmetic and SMT certificates must match their
`constraint_source` facts as described above. The receipt
(`kibi.proof-receipt.v2`) records `kind`,
`evidence_level`, the certificate and its digest (the sha256 of its canonical
JSON, computed by `code_certificates.pl`), or `certificate_rejection` with the
reason.

Whenever it reports evidence, Kibi re-checks the stored certificate's digest
and structure (and re-decides an arithmetic claim); the solver and workspace
checks run at ingest only. The digest is an unsigned hash: it catches edited
or corrupted receipts, not deliberate forgery, which review of the receipt
diff is for. A receipt that claimed proved but no longer re-checks counts as
tested, and coverage and `kibi proof explain` name the test and the reason
(`certificateRejections`).

A certificate strengthens end-to-end evidence; it never replaces the
journey test. `required_evidence: proved` makes the evidence-floor rule demand
proved, and its finding lists the claims no certificate derives
(`gapDetails.unprovedClaims`).

A `bun test` proof step that runs a `*.proof.test.*` file is never satisfied by
reused unit results, because reuse would leave no certificate.

## Architecture decision records

An ADR that states an invariant can be graded from the same records as a
requirement. It carries the claim fields (`semantic_text`, `logic_claims`,
`semantic_inventory` and its version, source field and hash),
`required_evidence`, `proof_exempt` with `proof_exempt_reason`, and the links
`specified_by`, `verified_by`, `validates` (from a test), `constrains` and
`requires_property`, `requires_predicate` or `requires_rule`. An ADR need not
carry claim fields, and one without a `semantic_inventory` is valid but never
reads `proved`. To start a ledger, take it from `kibi model` with
`mode: analyze` and mark each claim you ground as `modeled`.

An ADR that carries a ledger (`semantic_inventory`, its version or its source
hash) is held to a requirement's ingestion boundary unless its status is
`superseded`, `deprecated`, `retired`, `rejected`, `archived`, `removed` or
`deleted`; a `supersedes` link alone does not exempt it. The source hash and
spans match the statement, the ledger has one entry per proposition, and each
`modeled` entry has one grounding link. `kibi upsert`, `kibi sync` and
`kibi check --staged` refuse a ledger that no longer matches. A `kibi upsert`
that changes only the statement re-derives the stored ledger only while every
grounded claim survives (a new claim is `missing` until you ground it).
Rewording or removing a grounded claim is refused
(`modeled semantic_inventory entries (0) must equal logical grounding relationships (1)`):
use `kibi migrate` or edit the file.

The engine's `adr_proof_status` method reports each ADR's evidence level. It
takes `adrId` and the receipt parameters `verificationSnapshot`, `checkedAt`,
`maxAgeSeconds`, `bindingMode` and `testBindings`; without a snapshot no
receipt counts.

| Level | What earns it |
| --- | --- |
| `proved` | `tested`, the claims are declared and grounded, and a derived, code-scope certificate binding decides every applicable claim |
| `tested` | every linked scenario is feasible and has fresh, passing end-to-end receipts |
| `asserted` | a person stands behind the statement |
| `unverified` | nothing above |

`proofStatus` is `satisfied` when the level reaches the ADR's floor
(`required_evidence`, else `tested` for a firm ADR, else `unverified`),
`incomplete` when it does not, `exempt` with `proof_exempt: true` and a
reason, and `retired` for an ADR with one of the retired statuses above or one
that another decision supersedes. Links alone never
earn `tested` or `proved`. Unlike a requirement, an ADR is not asked for a
failure-side scenario, enumerated cases or implementing symbols, and
`kibi check` does not enforce an ADR's floor.

### Proving architectural invariants

Four common invariants need no kind of their own. Each recipe states the
invariant as one claim, grounds it with a set fact, and names the claim in a
test's `proves`; a scenario's end-to-end test still has to pass.

**Dependency boundary** (`source`). Kibi reads the imports of a layer itself.

```yaml
# fact: value_type set, operator subset_of,
#       value_set ["./ids.mjs", "node:path", "path"]
proof_contract:
  kind: source
  source:
    reader: references
    files: domain/**
    extract: imports
  proves: [CLAIM-...]
```

`subset_of` is an allow-list, so any other import fails, a relative path into
another layer included. With `operator: excludes` only the spellings you list
are refused. `imports` lists specifiers as written, and a Node built-in under
both of its spellings (`path` and `node:path`). Write one claim per layer.

**Conformance matrix** (`exhaustive`). Export the cells from the code, and
ground them with an `eq` set fact:

```js
export const CELLS = ADAPTERS.flatMap((a) => CASES.map((c) => `${a}:${c}`));
```

```yaml
proof_contract:
  kind: exhaustive
  domain_source:
    symbol_id: SYM-CELLS      # linked covered_by this test
  proves: [CLAIM-...]
```

Kibi loads `CELLS` itself and rejects a certificate that leaves a cell out.
The test reports whether each cell passed. The source file of the symbol that
`required_proofs` names must import the domain export itself, so give each
exhaustive proof its own file.

**Fault recovery** (`exhaustive`, with a `source` proof). Export the list of
crash points, and let the test crash at each one and check the invariant. The
list is the domain, as above. So that it does not fall behind the code, add a
second claim over the commit module's calls (`operator: subset_of`):

```yaml
proof_contract:
  kind: source
  source:
    reader: references
    files: store/commit.mjs
    extract: calls
  proves: [CLAIM-...]
```

A new call that the set does not allow fails the proof, which prompts a look
at the crash points. An imported function is listed under its own name and its
module's (`renameSync`, `fs.renameSync`). When the protocol is a transition
table, `state_machine` can also prove that a recovered state is reachable.

**Metamorphic relation** (`property`, or `exhaustive` over a finite set).
Random trials are a `property` test and earn `tested`, never `proved`. Over a
finite set the code exports (every edit kind with every entity type) the
`exhaustive` recipe proves the relation for exactly those members, and the
claim should say that it covers that set.

A runnable version of all four is
`documentation/tests/e2e/packed/adr-evidence-ladder.test.ts`.

## Integration configuration

Evidence production is configured in tracked, Kibi-managed
`.kb/proof/integrations.json`:

```json
{
  "version": "kibi.proof-integration.v1",
  "integrations": [
    {
      "id": "self-proof",
      "producer": "command",
      "command": ["node", "scripts/run-proof-producer.mjs"],
      "artifact": ".kb/proof/runs/self-proof.json",
      "targets": ["default"],
      "description": "Packed end-to-end step commands"
    },
    {
      "id": "web-e2e",
      "producer": "playwright",
      "command": ["npx", "playwright", "test"]
    },
    {
      "id": "api-tests",
      "producer": "junit",
      "command": ["pytest", "--junitxml=.kb/proof/runs/api-junit.xml"],
      "artifact": ".kb/proof/runs/api-junit.xml"
    }
  ]
}
```

- `command` is executed with `shell: false`, exactly as configured.
- The child environment always includes `KIBI_PROOF_RUN=1`. Runner
  configurations that must behave differently under a proof run (for example,
  Playwright `retries: 0`) should branch on this stable marker instead of
  guessing which output-path variable implies a proof run.
- `producer: command` lets Kibi synthesize the envelope from the process
  outcome (aggregate-run provenance). One process runs the steps of every
  selected test, so by default one failing step fails every test in the run.
  To have each test judged by its own steps, the command writes a
  `kibi.proof-test-report.v1` to the path in `KIBI_PROOF_TEST_REPORT` (see
  [per-test attribution](#per-test-attribution-for-command-integrations)).
- `producer: playwright` (or a custom id) expects the child to emit
  `kibi.proof-run.v1` at `KIBI_PROOF_OUTPUT`.
- `producer: junit` / `tap` make Kibi convert the native report at `artifact`
  into bound proof results using each test's `proof_bindings`.
- `description`, labels, and comments are cosmetic: editing them never
  invalidates proof. Execution-relevant edits (command, artifact, targets,
  options, bindings, contract) change the effective execution fingerprint and
  stale prior evidence.

`kibi init` never creates this file, and agents never hand-write it.
`kibi proof inspect --json` proposes a `command` integration for the
detected test runner (the `package.json` `test` script when there is one)
and returns `integrationPlan`, a hash-bound `kibi.migration-plan.v2` with one
`proof_integration_configure` action, plus the `contractDefaults` a
proof-bearing test's `proof_contract` uses. Review it, then apply it through
Kibi:

```bash
kibi proof inspect --json > inspection.json
jq '{plan: .integrationPlan, approvedPlanHash: .integrationPlan.planHash,
     approvedActionIds: [.integrationPlan.actions[].id]}' inspection.json \
  | kibi apply-plan --input -
```

MCP hosts pass the same three fields to `kb_apply_plan`. The plan binds the
hashes of the files the proposal came from (`package.json`, lockfiles,
runner configs) and is refused once one changed. A create plan is refused
once the file exists; `kibi proof inspect --update <id> --json` plans adding
or replacing one named integration and is bound to the file's current hash.
`--command "<command>"` (space-separated words or a JSON argv array)
proposes that command instead of the detected one, on a create or an update
plan. A `command` integration judges each selected test by the exit code of
the whole run, so when it runs the package's whole `test` script, any failing
test anywhere fails every proof obligation that names it and a suite with
unrelated failures proves nothing; `integrationPlanReason` says so. Narrow the
command to the proof-bearing tests (`kibi proof inspect --update <id>
--command "<command>" --json`) or have it write a per-test report (below). Greenfield repositories without a harness record proof integration
as **deferred** — Kibi does not install test frameworks.

## The canonical artifact: `kibi.proof-run.v1`

Most consumers never hand-write artifacts — `kibi prove` and its producers
do. Direct `kb_ingest_proof` calls are an integration path for custom
producers and agents.

```json
{
  "version": "kibi.proof-run.v1",
  "producer": { "name": "kibi-playwright-producer", "version": "1.0.1" },
  "executor": { "name": "playwright", "version": "1.57.0" },
  "integration": "web-e2e",
  "command_argv": ["npx", "playwright", "test", "--project=chromium"],
  "code_snapshot": "<64-hex snapshot captured before the run>",
  "environment": {
    "os": "linux",
    "arch": "x86_64",
    "runtime": { "name": "node", "version": "v24.15.0" },
    "artifacts": { "lockfile_digest": "<…>" }
  },
  "run": {
    "outcome": "passed",
    "exit_code": 0,
    "started_at": "2026-08-30T09:00:00.000Z",
    "finished_at": "2026-08-30T09:02:03.000Z"
  },
  "proof_results": [
    {
      "symbol_id": "SYM-PW-4F2A9C61B7D03E85",
      "target": "chromium",
      "outcome": "passed",
      "binding": "native_case",
      "native_id": "tests/checkout.spec.ts:4:5 › checkout › accepts a card",
      "attempts": {
        "status": "complete",
        "entries": [{ "outcome": "passed", "duration_ms": 2415 }]
      }
    }
  ]
}
```

Field contract:

| Field | Requirement |
| --- | --- |
| `version` | Literal `kibi.proof-run.v1` |
| `producer` | `{name, version?}` — the component that produced the artifact |
| `executor` | Optional `{name, version?}` — the underlying runner |
| `integration` | Configured integration id this run belongs to |
| `command_argv` | Non-empty; must equal the integration's configured command |
| `code_snapshot` | 64-hex; must equal the live snapshot captured before the run |
| `environment` | Typed JSON object; Kibi canonicalizes and hashes it |
| `run` | Run-level outcome, process exit code, ISO timestamps, optional `failure_phase` (`setup`, `collection`, `execution`, `teardown`, `infrastructure`) |
| `proof_results` | 1–100000 results, each shaped as below |

Each proof result:

| Field | Requirement |
| --- | --- |
| `symbol_id` | Non-empty stable proof symbol (`SYM-*`) |
| `target` | Ecosystem-neutral execution target |
| `outcome` | `passed`, `failed`, `timed_out`, `skipped`, `interrupted`, or `errored` |
| `binding` | `native_case` (individually observed) or `aggregate_run` (bound process outcome) |
| `native_id` | Optional native runner identity (provenance only) |
| `attempts` | `{status: "complete", entries: [{outcome, duration_ms?}]}` or `{status: "unavailable"}` |

### Attempt history is factual

Adapters report facts, never improve them. When a source format cannot prove
retry history, report `attempts: {status: "unavailable"}`. The strict
`all_required_first_attempt` policy:

- accepts complete history whose **first attempt** passed,
- rejects any known non-passing first attempt,
- **fails closed** on unavailable native history,
- accepts `aggregate_run` results only through the single Kibi-launched
  process invocation itself (the process attempt), which is known first-attempt
  evidence when the run passed with exit code 0.

### Run-level outcomes are authoritative

`run.outcome` — `passed`, `failed`, `errored`, `cancelled`, `timed_out`,
`interrupted`, `no_results` — is evaluated independently of individual
results. Under `all_required_first_attempt` a failed run never proves
anything, no matter how many results passed before the failure.

### `own_results_first_attempt`: one failing case does not erase a suite

A large end-to-end suite almost always has some failing or flaky case, and
under the strict policy that one case fails every receipt of the run. A
contract can opt into `success_policy: own_results_first_attempt` instead:

- a run whose outcome is `failed` in the `execution` phase (or with no phase)
  is judged per obligation, so an obligation whose own `native_case` result
  passed on its first attempt is proved even though other cases failed;
- the first-attempt rules above still apply to the obligation's own result;
- `aggregate_run` obligations still need the whole run to pass, because they
  have no result of their own;
- `errored`, `cancelled`, `timed_out`, `interrupted` and `no_results` runs,
  and failures in `setup`, `collection`, `teardown` or `infrastructure`, still
  refuse every obligation.

`@getkibi/cli/playwright-reporter` marks a run that only failed test cases as
`failure_phase: execution`; an error outside the test cases (config, global
setup, a spec that fails to load) is `setup`, a global timeout is `timed_out`
and an interrupted run is `interrupted`. Use the policy where the per-case
results are native, as with the Playwright reporter; keep the strict policy
where a run-level failure should block everything.

## Environments and fingerprints

Producers provide typed environment dimensions (OS, architecture, runtime,
container digest, lockfile digest, database image, device, deployment).
Kibi canonicalizes the object and derives `environment_hash` itself.

Each receipt stores the effective **execution fingerprint** and its
components (contract, integration, command, bindings, producer). A receipt
whose components differ from the test's current execution is stale, and the
drifted components are named:

- `kibi prove` prints `execution fingerprint changed since its previous
  receipt (integration, command)` for each re-proven test, and the JSON summary
  carries `fingerprintDrift` on that test's row.
- `kibi coverage` and `kb_coverage` list the same names as `fingerprintDrift`
  on the test's `receiptEvidence` row, beside the `stale_proof_receipt` gap.
- `kibi proof explain` prints `fingerprint drift for TEST-x: integration,
  command` and names the tests in the stale gap's reason.

A test whose contract, bindings or integration cannot be resolved is not
checked for drift; other rules report those. With
`KIBI_PROOF_BINDING_MODE=strict-snapshot` only `kibi prove` names the drift,
because every tracked change already stales a receipt by snapshot there.
After upgrading, a receipt recorded before an integration edit reports
`stale_proof_receipt`; run `kibi prove --stale` to refresh it.

## Receipt freshness scope

By default a receipt stays fresh until something *it depends on* changes, not
until any file in the workspace changes. Each receipt records a
`binding_hash` over:

- the test's `proof_contract`,
- the test document itself (excluding its `proof_receipts` history and its
  `links`, so adding or reordering a link does not invalidate the receipt;
  receipts written before links were excluded stay current), and
- the **code scope**: the current source-file content of every symbol in
  - the contract's `required_proofs` (the test's own executable code),
  - the test's `proof_bindings`, and
  - every production symbol linked `covered_by` this test.

The binding also covers:

- what the code a contract loads depends on: every workspace file that the
  `domain_source`, `value_source`, `domains`, `predicate_source`,
  `harness_for`, `initial_source` and `pattern_source` symbols, or a source
  module (routes, validator, drizzle schema), import or name by a literal
  path, directly or not, tracked or Git-ignored. A type-only TypeScript import
  counts only for a `typecheck` contract. A path the code computes at run time
  is not seen.
- the test's declared proof steps (`proof/steps/` or `proof/steps.json`, or the
  source its integration's `run-steps` command names). Reformatting them
  changes nothing.

Editing any of those files (or deleting one) changes the binding, so that
test's receipts go stale until `kibi prove` runs again. Edits elsewhere leave
them fresh. A receipt written before imports and steps entered the binding
stays current, on its old binding, until a newer receipt of the test carries
another binding or it expires (seven days at most). Keep `covered_by` links accurate: they decide which production
code a receipt vouches for. Set `KIBI_PROOF_BINDING_MODE=strict-snapshot` to
instead bind every receipt to the whole-workspace snapshot it was proven on.

A test that reads the project (a source proof, or a certificate that reads a
domain, value or pattern from code) is also held to its binding, and the
workspace snapshot cannot stand in for that: the snapshot leaves out
Git-ignored files and `docs/`. In both modes such a receipt goes stale when a
file its binding covers changes, also one Git does not see: the files listed
for its reader, or the source file of the code symbol it reads, and what a
file loaded as code (that symbol's, or a routes, validator or Drizzle module)
imports. A checkout where a covered file is missing or generated
differently shows the receipt as stale.

Both the binding and the snapshot are computed from repository-relative paths
and file contents only, so a CI runner and a developer checkout of the same
commit agree:

- the workspace snapshot names each file by its repository-relative path in
  Unicode NFC, so a checkout whose filesystem reports decomposed names hashes
  the same as one that reports composed names, wherever the repository lives;
- a test document and each symbol's `sourceFile` are located through their
  normalized repository-relative path (`./a.ts`, `a\b.ts` and an absolute
  path inside the checkout all name the same file);
- a `sourceFile` that leaves the repository (a `..` escape or another
  machine's absolute path) contributes the fixed marker `outside-workspace`
  instead of whatever that path holds on the current machine.

### Old tests on new code

The freshness scope above is also how a weakened test can go unnoticed: when a
change edits both a test that verifies a firm requirement and the code in that
requirement's scope, `kibi prove` re-runs the edited test, it passes, and the
requirement is `tested` again. `kibi proof replay-base --base <ref>` reports
those tests and runs each one's version from `<ref>` against the new code
(`passes`, `fails`, `not_runnable` or `skipped`) and gives each result a
verdict: `expected_change` when the range restates the requirement,
`possible_weakening` when the old test fails and the new test has fewer or
looser checks, `behaviour_changed` when it was only rewritten, and
`not_runnable` for environment failures. It is report only and never changes
an exit code or a receipt; see the
[CLI reference](cli-reference.md#kibi-proof-replay-base---base-ref).

The pre-commit hook (`kibi check --staged`) runs the cheap part of the same
report on every commit: it selects the tests of firm requirements that the
commit edits together with the code they cover, compares each one's checks with
`HEAD`, and only for a test that lost or loosened a check, on a requirement the
commit leaves alone, replays the `HEAD` version against the staged tree. When
that old test fails it prints a warning naming the test, the requirement and
the lost check. The warning never blocks the commit or writes a receipt. The
honest exits are to restore the check, or, when the rule really changed, to
supersede the requirement with the owner's words.
`KIBI_STAGED_WEAKENING_WARNING=0` turns it off and
`KIBI_STAGED_WEAKENING_TIMEOUT=<seconds>` (default 120) bounds the replay.

## Receipt history compaction

Every `kibi prove` run appends one receipt per test, so a long-lived branch
would otherwise accumulate receipts that can no longer change any decision.
Ingest compacts each history as it appends
(`kibi.proof-receipt-compaction.v1`), keeping only:

- the newest receipt, and the newest passing receipt;
- for the current binding and for the live snapshot, the newest receipt per
  verification scope and contract hash — exactly the receipts coverage selects
  from.

Compaction is deterministic and only removes receipts: the kept receipts are
the originals, in their original order, so every coverage decision is the
same before and after. Stores written before compaction can be compacted
once with `kibi proof compact` (`--dry-run` reports what would be removed).

## Per-test attribution for command integrations

A `command` integration is one process. When it writes a
`kibi.proof-test-report.v1` to the path Kibi passes in
`KIBI_PROOF_TEST_REPORT`, each selected test is evaluated against its own
steps:

```json
{
  "version": "kibi.proof-test-report.v1",
  "tests": [
    {
      "test_id": "TEST-checkout",
      "outcome": "failed",
      "steps": [
        { "step_index": 1, "command": ["bun", "test", "checkout"], "outcome": "failed", "exit_code": 1 }
      ]
    }
  ]
}
```

Tests whose steps all passed receive passing receipts even when the process
exited non-zero; only tests with a failing step receive failing receipts. The
`kibi prove` summary lists `attribution: "per_test"` and the `failedSteps`
(test, step, command, outcome, exit code) for that integration. Attribution
fails closed: with no report, a report that omits or duplicates a selected
test, a test reported `passed` over a failing step, or a failing process whose
report blames no test, the whole run is evaluated as one unit as before
(`attribution: "aggregate"` with an `attributionReason`). A valid report in
which every test passed is also `per_test`. Kibi's own
`scripts/run-proof-producer.mjs` writes this report.

### `kibi proof run-steps`

Projects do not need their own producer script. Declare each proof-bearing
test's steps (argv arrays, no shell) in its own file under `proof/steps/`,
named after the test id. `proof/steps/TEST-checkout.json`:

```json
{ "test_id": "TEST-checkout", "steps": [["bun", "test", "./tests/checkout.test.ts"]] }
```

One file per test means two branches that each add a test never edit the same
file, so their merges do not conflict. A file whose `test_id` differs from its
name is refused. When `proof/steps/` does not exist, Kibi reads
`proof/steps.json` instead, one JSON array of the same entries:

```json
[
  { "test_id": "TEST-checkout", "steps": [["bun", "test", "./tests/checkout.test.ts"]] },
  { "test_id": "TEST-cart", "steps": [["node", "--test", "tests/cart.test.js"]] }
]
```

To move an existing project, write each entry of `proof/steps.json` to
`proof/steps/<test_id>.json` and delete `proof/steps.json`.

and make `kibi proof run-steps` the integration's command:

```json
{ "id": "unit", "producer": "command", "command": ["npx", "kibi", "proof", "run-steps"], "targets": ["default"] }
```

It runs the steps of the tests `kibi prove` selected, each distinct argv once
(in its own process group, with a timeout from `KIBI_PROOF_STEP_TIMEOUT_MS`),
and writes the per-test report, so each test gets its own receipt. Ctrl-C
during `kibi prove` stops the whole process group of the producer, so no test
worker is left running.

## Trust boundary

Local proof evidence is trusted as part of the local execution environment.
An out-of-process adapter can lie just as an in-process reporter can lie.
Kibi's guarantees are about binding, policy, freshness, and history — not
independent attestation. The envelope is designed so CI identities,
signatures, or attestations can be added later.

## Representative recipes

- **Web UI (Playwright, optional native producer):** register
  `@getkibi/cli/playwright-reporter` in `playwright.config.ts`; add a
  `playwright` integration; the reporter emits `kibi.proof-run.v1` with
  producer name `kibi-playwright-producer`. Obligations map to `SYM-PW-*`
  case symbols. Kibi does not depend on Playwright.
- **API (pytest via JUnit XML):** run `pytest --junitxml=…` with a `junit`
  integration; author `proof_bindings` mapping native test ids to symbols;
  attempt history is `unavailable` (standard JUnit XML has no retry data).
- **JVM/.NET libraries:** Maven/Gradle/dotnet produce JUnit XML; same adapter
  path as pytest.
- **Go/Rust:** `go test -json` or TAP-consuming harnesses via the `tap`
  integration; TAP has no retry history, so attempts are `unavailable`.
- **Database products:** a command integration that starts a cluster,
  migrates, writes, replicates, and reads; obligations bound with
  `aggregate_run` provenance.
- **CLI tools:** a command integration running the installed binary and
  asserting observed behavior.
- **Custom/proprietary runners:** emit `kibi.proof-run.v1` directly and call
  `kb_ingest_proof`, or wrap the run in a command integration.

Examples live in [docs/examples/proof](examples/proof/) and are validated
against the schema in CI.

## Common failures and fixes

| Error | Cause | Fix |
| --- | --- | --- |
| `No proof integration configuration at .kb/proof/integrations.json` | Proof is not configured for this repository yet | Run `kibi proof inspect --json` and apply its `integrationPlan` with `kb_apply_plan` / `kibi apply-plan` |
| `integration '<id>' … is not configured in .kb/proof/integrations.json` | A test names an integration the file lacks | Run `kibi proof inspect --update <id> --json` and apply the plan |
| `artifact command_argv does not match the configured command` | Command drift | Run through `kibi prove` so the configured command executes |
| `captured snapshot is not the live workspace snapshot` | Tracked files changed between capture and ingest | Re-run `kibi prove`; do not edit the tree mid-proof |
| `run did not pass (outcome: …)` | Run-level failure despite passing results | Fix the run (setup/teardown/infrastructure); rerun |
| `attempt history unavailable` | Source format carries no retry data | Accept aggregate provenance, or use a producer with complete history |
| `missing proof result` | Producer never reported a required obligation | Ensure the obligation ran in the configured integration/target |
| `proof_receipts is append-only` | History was rewritten by hand | Update via the engine (`kibi prove`, `kibi proof compact`); never edit history |
| Every test of a `command` integration failed for one step | The command wrote no `kibi.proof-test-report.v1` | Write the report to `KIBI_PROOF_TEST_REPORT`; the summary's `attributionReason` says why it was not used |
| Receipts stale after code changes | The edit touched code in a test's [freshness scope](#receipt-freshness-scope) | Re-run `kibi prove` for the affected tests |

## For agent workflows

Bundled skill guidance is in `kibi-usage` → `resources/proof-first.md` (the
short path from a recorded rule to `tested`) and `resources/proof.md`
(`kb_skills` with `action: "load"` and `id: "kibi-usage"`, then `action: "read"`).
Deterministic discovery: `kibi proof inspect --json`.

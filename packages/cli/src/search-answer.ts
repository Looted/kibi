import {
  type StillRestedOn,
  stillRestedOn,
} from "@getkibi/agent-core/assumption-text";
import {
  type EarlierReason,
  REASON_NOT_RECORDED,
} from "@getkibi/agent-core/reason-text";
import { type Firmness, effectiveFirmness } from "./decision-firmness.js";
import { requirementSemanticText } from "./extractors/markdown.js";
import {
  CLOSED_REQUIREMENT_FACTOR,
  type IntentSearchMatch,
  isClosedRequirement,
} from "./intent-search.js";
import {
  type NegativePathMarker,
  negativePathTitle,
} from "./negative-path-facts.js";
import {
  escapeAtom,
  normalizeEntityId,
  parseAtomList,
  parseEntityFromList,
  parseListOfLists,
  parseTriples,
} from "./prolog/codec.js";
import { isProvenanceStub } from "./provenance-stub.js";
import { entityRowsGoal } from "./public/operations/discovery-entities.js";
import { runOperationJsonQuery } from "./public/operations/prolog-json.js";
import type {
  PrologPort,
  PrologQueryResult,
} from "./public/operations/runtime-types.js";
import {
  CURRENT_REQ_STATUSES,
  FACT_LINKS,
  SUPERSEDED_ADR_STATUSES as LIFT_SUPERSEDED_ADR_STATUSES,
  assumedScenarioIds,
  liftAssumedFact,
  liftTestTargets,
  owningRequirements,
} from "./requirement-lifting.js";
import { compareCodeUnits, loadMarkdownBody } from "./search-ranking.js";

export { CURRENT_REQ_STATUSES, FACT_LINKS, owningRequirements };

export const SUPERSEDED_ADR_STATUSES = LIFT_SUPERSEDED_ADR_STATUSES;

/**
 * The answer layer turns ranked matches into what an agent asking "what
 * governs this?" needs: the current requirements that apply, why (ADRs, with
 * an excerpt of their decision), what must stay true (linked facts), what
 * verifies it (scenarios and tests), what the existing checks say about it
 * (contradiction and scenario-feasibility witnesses, exceptions, and what is
 * still unknown), and the KB snapshot the answer was computed from.
 * Superseded or deprecated requirements are listed separately so they are
 * never read as current policy, and observation facts are labelled as notes,
 * not rules. Tests are collected through the canonical
 * REQ -specified_by-> SCEN -verified_by-> TEST path as well as direct
 * requirement links, and each says how it was reached. Graph links are
 * discovery, not proof, and a verdict of `none` means no check named the
 * requirement, not that it is proven.
 */
export type SearchAnswerEntity = Readonly<{
  id: string;
  title: string;
  status?: string;
  /**
   * Requirements and ADRs: how firmly the decision was made. `firm` (a human
   * stated it; ask before changing), `default` (supersede it with evidence),
   * `exploratory` (a guess to revisit).
   */
  firmness?: Firmness;
}>;

/**
 * A test verifying a governing requirement. `via` is `"direct"` for a test
 * linked to the requirement itself, or the id of the scenario it verifies.
 */
export type SearchAnswerTest = SearchAnswerEntity & Readonly<{ via: string }>;

/** An ADR with the opening of its decision (or rationale) section. */
export type SearchAnswerRationale = SearchAnswerEntity &
  Readonly<{ source?: string; excerpt?: string }>;

/** A blocking finding of an existing check that names the requirement. */
export type SearchAnswerWitness = Readonly<{
  check: "domain-contradictions" | "scenario-feasibility";
  status: "contradiction" | "infeasible";
  /** The other requirement in a contradiction, or the forbidding one. */
  with?: string;
  scenario?: string;
  facts: readonly string[];
  detail: string;
}>;

/**
 * What the checks could not decide for the requirement: rule overlaps they
 * could not classify, scenarios whose feasibility is unknown, propositions
 * still ambiguous or ontology gaps, a missing clause ledger, or a verdict
 * that could not be computed.
 */
export type SearchAnswerUnknown = Readonly<{
  kind:
    | "contradiction_unresolved"
    | "feasibility_unknown"
    | "unresolved_proposition"
    | "analysis_incomplete"
    | "verdict_unavailable";
  detail: string;
  entities: readonly string[];
}>;

export type SearchAnswerVerdict = Readonly<{
  /**
   * The worst finding: `contradiction` or `infeasible` when a blocking
   * witness exists, `unknown` when only unknowns remain, `none` when no
   * check named the requirement (absence of a witness is not proof).
   */
  status: "contradiction" | "infeasible" | "unknown" | "none";
  witnesses: readonly SearchAnswerWitness[];
}>;

/** A requirement that `exempts` the governing one. */
export type SearchAnswerException = SearchAnswerEntity &
  Readonly<{ approvedBy?: string }>;

/**
 * A linked fact says what it states in its typed form, so an agent can read
 * `has_role(alice, admin)` or `user.role_assignment max_roles lte 2` without
 * opening the entity, and `ask` is the kb_query that reproduces the fact's
 * own tuple as precisely as kb_query supports: a property or subject fact by
 * its keys; a predicate fact by name plus, when a project `predicate_schema`
 * or the built-in signature declares its arguments, `where` over the key
 * arguments (the declared `key_arguments`, else the argument named `subject`,
 * else the first), otherwise its full positional `args`. Pasted, it returns
 * the fact and only facts sharing those key arguments.
 */
export type SearchAnswerFact = Omit<SearchAnswerEntity, "title"> &
  Readonly<{ title?: string; factKind?: string; claim?: string; ask?: string }>;

/**
 * Who a requirement's recorded reason came from and when, read from its
 * origin: `by` is the person who approved it (`origin.approved_by`), else
 * the origin's kind (`human`, `agent` or `import`); `on` is the date the
 * origin was recorded. A migration origin names neither.
 */
export type SearchAnswerReasonSource = Readonly<{ by: string; on?: string }>;

/**
 * Why a governing requirement is what it is, as recorded in the KB. `from`
 * names where the text came from: the `rationale` field, the "Why this
 * changed" section, a Why, Rationale or Context section, or a linked ADR.
 * `said` (not on an ADR's reason) says who it came from and when.
 * `recorded: false` means none of them holds a reason; nothing else is
 * evidence of one. `text` is absent only when the answer was cut to its byte
 * budget; `cut` then says so and names the kb_query that reads it.
 */
export type SearchAnswerReason =
  | Readonly<{
      recorded: true;
      text?: string;
      /**
       * Present when `text` is not the whole reason: how much was left out
       * and the call that shows it whole.
       */
      cut?: string;
      from: "rationale" | "why_this_changed" | "section" | "adr";
      said?: SearchAnswerReasonSource;
    }>
  | Readonly<{ recorded: false }>;

export type SearchAnswerRequirement = SearchAnswerEntity &
  Readonly<{
    score: number;
    via: string;
    /**
     * What the requirement says: its `semantic_text`, else the statement its
     * body derives, at most `statementChars` characters. Absent when neither
     * holds prose or the byte bound cut it.
     */
    statement?: string;
    /**
     * Present when `statement` is shortened: the `kb_query` call that shows it
     * whole. Absent with `statement`.
     */
    statementCut?: string;
    why: SearchAnswerReason;
    /**
     * What the requirement rests on (`rests_on`), in the stater's words.
     * Absent when it records none.
     */
    restsOn?: readonly string[];
    /**
     * What closed requirements this one supersedes rested on that its own
     * `rests_on` does not hold. Absent when there is none.
     */
    stillRestedOn?: readonly StillRestedOn[];
    /**
     * The reason each requirement this one supersedes recorded, so a
     * replaced reason is not lost; an entry without `reason` records none.
     * Absent when it supersedes none.
     */
    earlierReasons?: readonly EarlierReason[];
    facts: readonly SearchAnswerFact[];
    /**
     * Linked facts the answer left out (over the per-requirement limit or
     * cut to fit the byte budget) and the kb_query that lists them all.
     */
    moreFacts?: Readonly<{ count: number; ask: string }>;
    scenarios: readonly SearchAnswerEntity[];
    tests: readonly SearchAnswerTest[];
    adrs: readonly SearchAnswerEntity[];
    verdict: SearchAnswerVerdict;
    exceptions: readonly SearchAnswerException[];
    unknowns: readonly SearchAnswerUnknown[];
    /**
     * Why a firm requirement is in doubt (the code was recorded as
     * contradicting it, or changed after it was recorded); absent otherwise.
     */
    doubt?: string;
    /**
     * Set when the code implementing a firm requirement got its current
     * behaviour before the requirement was recorded: the record was not
     * checked against it. A note, not doubt; absent otherwise.
     */
    codeNote?: string;
  }>;

export type CompactSearchAnswerRequirement = Omit<SearchAnswerEntity, "title"> &
  Readonly<{
    /**
     * Absent when `statement` begins with it (compared with whitespace runs
     * collapsed): the title is that opening, and the result row of the same
     * id gives it as well.
     */
    title?: string;
    score: number;
    via: string;
    statement?: string;
    statementCut?: string;
    why: SearchAnswerReason;
    restsOn?: readonly string[];
    stillRestedOn?: readonly StillRestedOn[];
    earlierReasons?: readonly EarlierReason[];
    facts?: readonly SearchAnswerFact[];
    moreFacts?: Readonly<{ count: number; ask: string }>;
    scenarios?: readonly SearchAnswerEntity[];
    tests?: readonly SearchAnswerTest[];
    adrs?: readonly SearchAnswerEntity[];
    verdict?: SearchAnswerVerdict;
    exceptions?: readonly SearchAnswerException[];
    unknowns?: readonly SearchAnswerUnknown[];
    doubt?: string;
    codeNote?: string;
  }>;

/** The KB the answer was computed from. */
export type SearchAnswerScope = Readonly<{
  branch: string | null;
  snapshotId: string;
  syncedAt: string | null;
  syncState?: "fresh" | "stale" | "unknown";
  staleReasonCount?: number;
}>;

/**
 * A matched fact, scenario, test or symbol that no requirement owns, with
 * its 1-based `rank` in the search results. When the top-ranked match is
 * here, the governing list was reached through lower-ranked matches, and
 * the answer says so instead of presenting those requirements as the top
 * match's.
 */
export type SearchAnswerUngoverned = SearchAnswerFact &
  Readonly<{
    type: string;
    rank: number;
    /**
     * The governing requirement's fact on the same predicate and key
     * arguments that this unlinked fact disagrees with; that fact holds.
     */
    overriddenBy?: Readonly<{
      fact: string;
      requirement: string;
      claim?: string;
    }>;
    /**
     * Set on a negative-path fact: a rejecting scenario assumes it, so it
     * describes a situation that must not happen. Its title carries the
     * "Forbidden: " prefix.
     */
    negativePath?: NegativePathMarker;
  }>;

/**
 * A requirement the question matched that no longer governs, with the
 * requirement that replaced it and, for a requirement, its recorded reason
 * ("reason not recorded" when it has none).
 */
export type SearchAnswerNotGoverning = SearchAnswerEntity & {
  supersededBy?: string;
  reason?: string;
};

/**
 * The answer layer. Its keys are in reading order: what governs first, then
 * the flags that say whether it was cut, then evidence, look-alike rows and
 * notes. `truncated` is true only when a governing requirement's statement or
 * reason was shortened or a governing requirement was left out; evidence left
 * out is counted in `droppedEvidence`.
 */
export type SearchAnswer = Readonly<{
  governing: readonly SearchAnswerRequirement[];
  truncated: boolean;
  droppedEvidence: number;
  version: "kibi.search-answer.v1";
  rationale: readonly SearchAnswerRationale[];
  notGoverning: readonly SearchAnswerNotGoverning[];
  observations: readonly SearchAnswerEntity[];
  ungoverned: readonly SearchAnswerUngoverned[];
  scope: SearchAnswerScope;
  note: string;
}>;

export type CompactSearchAnswer = Readonly<{
  governing: readonly CompactSearchAnswerRequirement[];
  truncated?: boolean;
  droppedEvidence?: number;
  version: "kibi.search-answer.v1";
  rationale?: readonly SearchAnswerRationale[];
  notGoverning?: readonly SearchAnswerNotGoverning[];
  observations?: readonly SearchAnswerEntity[];
  ungoverned?: readonly SearchAnswerUngoverned[];
  scope: SearchAnswerScope;
  note?: string;
}>;

/**
 * The ids of the entities the answer quotes: governing requirements with a
 * statement (even when clipped at `statementChars`, since a card line clips
 * tighter) and facts (governing or not) with their claim. kb_search returns
 * these entities' results without their text.
 */
export function answerQuotedIds(
  answer: SearchAnswer | CompactSearchAnswer,
): Set<string> {
  const ids = new Set<string>();
  const addFact = (fact: SearchAnswerFact) => {
    if (fact.claim !== undefined) ids.add(fact.id);
  };
  for (const requirement of answer.governing) {
    if (requirement.statement !== undefined) ids.add(requirement.id);
    requirement.facts?.forEach(addFact);
  }
  answer.ungoverned?.forEach(addFact);
  return ids;
}

export type SearchAnswerOptions = Readonly<{
  /** Root that ADR sources resolve against; without it no excerpts. */
  workspaceRoot?: string;
  /** The Git branch identity of the attached KB. */
  branch?: string | null;
  /**
   * `summary` leaves out each fact's `ask` call (kb_search without
   * `fields: "full"`); `full` (the default here) keeps it.
   */
  detail?: "summary" | "full";
  /** Confirmed freshness state of the compiled branch store at answer time. */
  syncState?: "fresh" | "stale" | "unknown";
  /** Number of confirmed uncompiled changes when `syncState` is `"stale"`. */
  staleReasonCount?: number;
  /** Concise staleness warning prepended to `answer.note` when stale. */
  staleWarningNote?: string;
  /**
   * The ranking's top matches are close (the query analysis is ambiguous):
   * the note says the governing list holds candidates to confirm.
   */
  ambiguous?: boolean;
  /**
   * Additional supersession edges (superseded id -> superseding id) known from
   * the decision corpus so a superseded requirement is never named governing
   * even before its replacement is synced into the branch store.
   */
  supersededBy?: Readonly<Record<string, string>>;
}>;

/**
 * Share of the best candidate's score a superseded requirement needs for its
 * replacement to be proposed.
 */
export const SUCCESSOR_PULL_RATIO = 0.8;
/** Closed requirements a governing one is read against, at most. */
const MAX_PREDECESSORS = 4;
const ANSWER_RELATIONSHIPS = [
  "specified_by",
  "verified_by",
  "validates",
  "assumes",
  "implements",
  "constrains",
  "requires_property",
  "requires_predicate",
  "requires_rule",
  "supersedes",
  "relates_to",
  "exempts",
] as const;
/** Properties the answer reads from a linked entity. */
const ROW_KEYS = [
  "id",
  "title",
  "status",
  "fact_kind",
  "approved_by",
  "firmness",
  "rationale",
  "rests_on",
  "semantic_text",
  "origin",
  "source",
  "sourceFile",
  "predicate_namespace",
  "predicate_name",
  "predicate_args",
  "polarity",
  "subject_key",
  "property_key",
  "operator",
  "value_type",
  "value_string",
  "value_int",
  "value_number",
  "value_bool",
  "value_set",
  "unit",
] as const;

export const SEARCH_ANSWER_LIMITS = {
  seeds: 10,
  governing: 5,
  perRequirement: 4,
  /**
   * Linked facts listed per governing requirement. Facts are what an answer
   * states, so a requirement with several clauses keeps more of them than
   * of its scenarios or tests.
   */
  factsPerRequirement: 8,
  rationale: 3,
  notGoverning: 5,
  observations: 3,
  ungoverned: 5,
  /** Entity rows loaded per answer, the matched seeds included. */
  entityLoads: 70,
  maxBytes: 16_384,
  /** Title length (characters) kept when an answer must shrink to fit. */
  titleChars: 160,
  /** Characters of an ADR decision kept as its excerpt. */
  excerptChars: 280,
  /** Characters of a governing requirement's reason shown whole. */
  reasonChars: 1200,
  /** Characters of a governing requirement's statement kept. */
  statementChars: 1200,
  /** Characters of a witness or unknown detail kept. */
  detailChars: 240,
} as const;

type Edge = Readonly<{ rel: string; from: string; to: string }>;
type Row = Record<string, unknown>;

export function text(value: unknown): string {
  return value == null ? "" : String(value);
}

export function unique(ids: readonly string[]): string[] {
  return [...new Set(ids.filter((id) => id.length > 0))];
}

export function brief(entity: Row): SearchAnswerEntity {
  const status = text(entity.status);
  const firmness = effectiveFirmness(
    entity.type,
    entity.firmness,
    entity.origin,
  );
  return {
    id: text(entity.id),
    title: text(entity.title),
    ...(status ? { status } : {}),
    ...(firmness ? { firmness } : {}),
  };
}

export function queryCall(args: Record<string, unknown>): string {
  return `kb_query(${JSON.stringify(args)})`;
}

/**
 * The declared arguments of a predicate fact's schema: a project
 * `predicate_schema` or the built-in signature kb_query resolves `where`
 * names against. `keyArguments` is empty when the schema declares none.
 */
export type PredicateFactSchema = Readonly<{
  argumentNames: readonly string[];
  keyArguments: readonly string[];
}>;

/**
 * The `where` filter that selects the facts sharing a predicate fact's key
 * arguments: the schema's `key_arguments`, else the argument named `subject`,
 * else the first argument. Undefined when the schema does not fit the fact
 * (arity) or no key argument has a value, so the caller falls back to
 * positional args.
 */
export function predicateKeyFilter(
  args: readonly string[],
  schema: PredicateFactSchema,
): Record<string, string> | undefined {
  const names = schema.argumentNames;
  if (names.length !== args.length) return undefined;
  const declared = schema.keyArguments.filter((key) => names.includes(key));
  const keys =
    declared.length > 0
      ? declared
      : [names.includes("subject") ? "subject" : (names[0] as string)];
  const where: Record<string, string> = {};
  for (const key of keys) {
    const value = args[names.indexOf(key)];
    if (value) where[key] = value;
  }
  return Object.keys(where).length > 0 ? where : undefined;
}

/**
 * Whether two predicate facts state the same predicate, namespace and key
 * arguments with other values or polarity. Without declared key arguments
 * two tuples may both hold (alice has two roles), so no pair is claimed.
 */
export function disagreeingPredicateFacts(
  left: Row,
  right: Row,
  schema: PredicateFactSchema | undefined,
): boolean {
  if (
    schema === undefined ||
    !schema.keyArguments.some((key) => schema.argumentNames.includes(key))
  )
    return false;
  if (text(left.fact_kind) !== "predicate") return false;
  if (text(right.fact_kind) !== "predicate") return false;
  if (text(left.predicate_name) !== text(right.predicate_name)) return false;
  const namespace = (row: Row) => text(row.predicate_namespace) || "default";
  if (namespace(left) !== namespace(right)) return false;
  const argsOf = (row: Row) =>
    Array.isArray(row.predicate_args) ? row.predicate_args.map(text) : [];
  const leftArgs = argsOf(left);
  const rightArgs = argsOf(right);
  const leftKey = predicateKeyFilter(leftArgs, schema);
  const rightKey = predicateKeyFilter(rightArgs, schema);
  // A missing right key never stringifies like a present left one.
  if (
    leftKey === undefined ||
    JSON.stringify(leftKey) !== JSON.stringify(rightKey)
  )
    return false;
  const leftDenies = text(left.polarity) === "deny";
  const rightDenies = text(right.polarity) === "deny";
  return (
    leftDenies !== rightDenies ||
    leftArgs.some((value, index) => value !== rightArgs[index])
  );
}

/** Typed statement and follow-up query of a linked fact, by fact kind. */
export function factDetail(
  fact: Row,
  schema?: PredicateFactSchema,
): Omit<SearchAnswerFact, keyof SearchAnswerEntity> {
  const factKind = text(fact.fact_kind);
  const base = factKind ? { factKind } : {};
  const predicate = text(fact.predicate_name);
  if (factKind === "predicate" && predicate) {
    const args = Array.isArray(fact.predicate_args)
      ? fact.predicate_args.map(text)
      : undefined;
    const polarity = text(fact.polarity) === "deny" ? " [deny]" : "";
    const namespace = text(fact.predicate_namespace);
    const call: Record<string, unknown> = {
      predicate,
      ...(namespace && namespace !== "default" ? { namespace } : {}),
    };
    if (args !== undefined && args.length > 0) {
      const where = schema ? predicateKeyFilter(args, schema) : undefined;
      if (where) call.where = where;
      else call.args = args.map((value) => (value === "" ? null : value));
    }
    return {
      ...base,
      claim: `${predicate}(${args?.join(", ") ?? text(fact.predicate_args)})${polarity}`,
      ask: queryCall(call),
    };
  }
  const subjectKey = text(fact.subject_key);
  const propertyKey = text(fact.property_key);
  if (factKind === "property_value" && subjectKey && propertyKey) {
    const unit = text(fact.unit);
    const valueType = text(fact.value_type) || "string";
    const value = text(fact[`value_${valueType}`]);
    const claim = `${subjectKey} ${propertyKey} ${text(fact.operator) || "eq"} ${value}${unit ? ` ${unit}` : ""}`;
    return { ...base, claim, ask: queryCall({ subjectKey, propertyKey }) };
  }
  if (factKind === "subject" && subjectKey) {
    return { ...base, claim: subjectKey, ask: queryCall({ subjectKey }) };
  }
  return base;
}

export function edgesGoal(ids: readonly string[]): string {
  const idList = ids.map((id) => `'${escapeAtom(id)}'`).join(",");
  return `kb_relationship_edges([${ANSWER_RELATIONSHIPS.join(",")}], [${idList}], Edges)`;
}

/**
 * For each predicate fact among `ids`, the argument names and key arguments
 * of the schema kb_query resolves its `where` names against: the project
 * `predicate_schema` of its namespace and name, else the built-in signature.
 * Facts of other kinds, and predicates without a schema, yield no row.
 */
export function factSchemasGoal(ids: readonly string[]): string {
  const idList = ids.map((id) => `'${escapeAtom(id)}'`).join(",");
  return `findall([FactId,Names,Keys], (member(FactId, [${idList}]), kb:predicate_fact(FactId, Ns, Name, _, _), ((kb:predicate_schema(SchemaId, Ns, Name, _, Names, _) -> ((kb_entity(SchemaId, fact, Props), memberchk(key_arguments=KeysRaw, Props), kb:normalize_term_atom_list(KeysRaw, Keys)) -> true ; Keys = [])) ; (kb:builtin_decision_predicate(Ns, Name, _, KeyPositions, _), kb:builtin_predicate_signature(Name, _, Names), findall(Key, (member(P, KeyPositions), nth1(P, Names, Key)), Keys)))), Schemas)`;
}

export function parseFactSchemas(
  raw: string | undefined,
): Map<string, PredicateFactSchema> {
  const schemas = new Map<string, PredicateFactSchema>();
  for (const [id, names, keys] of parseTriples(String(raw))) {
    schemas.set(normalizeEntityId(id), {
      argumentNames: parseAtomList(names),
      keyArguments: parseAtomList(keys),
    });
  }
  return schemas;
}

/**
 * The part of the KB graph the answer reads, fetched in batches: each
 * `fetch` is one engine round trip for every id whose edges or row are not
 * known yet. Answering used to cost one round trip per edge hop and per
 * linked entity; on a journaled engine each costs a polling interval, which
 * made a warm search take seconds.
 */
export class AnswerGraph {
  private readonly edgesById = new Map<string, Edge[]>();
  private readonly rows = new Map<string, Row | null>();
  private rowLoads = 0;
  truncated = false;

  constructor(
    private readonly prolog: Pick<PrologPort, "query">,
    private readonly rowBudget: number,
  ) {}

  seed(entity: Row): void {
    const id = text(entity.id);
    if (id) this.rows.set(id, { ...entity });
  }

  row(id: string): Row | null {
    return this.rows.get(id) ?? null;
  }

  /** Edges touching any of `ids` that were fetched, without duplicates. */
  edgesOf(ids: readonly string[]): Edge[] {
    const seen = new Set<string>();
    const edges: Edge[] = [];
    for (const id of ids) {
      for (const edge of this.edgesById.get(id) ?? []) {
        const key = `${edge.rel}|${edge.from}|${edge.to}`;
        if (seen.has(key)) continue;
        seen.add(key);
        edges.push(edge);
      }
    }
    return edges;
  }

  /**
   * Fetch missing edges and rows in one query. `alsoGoal` is conjoined so a
   * further lookup shares the round trip; its bindings are returned.
   */
  async fetch(
    request: Readonly<{
      edges?: readonly string[];
      rows?: readonly string[];
      alsoGoal?: string;
    }>,
  ): Promise<PrologQueryResult["bindings"]> {
    const edgeIds = unique(request.edges ?? []).filter(
      (id) => !this.edgesById.has(id),
    );
    const wanted = unique(request.rows ?? []).filter(
      (id) => !this.rows.has(id),
    );
    const room = Math.max(0, this.rowBudget - this.rowLoads);
    if (wanted.length > room) this.truncated = true;
    const rowIds = wanted.slice(0, room);
    const goals = [
      ...(edgeIds.length > 0 ? [edgesGoal(edgeIds)] : []),
      ...(rowIds.length > 0 ? [entityRowsGoal(rowIds, ROW_KEYS)] : []),
      ...(request.alsoGoal ? [request.alsoGoal] : []),
    ];
    if (goals.length === 0) return {};
    const result = await this.prolog.query(goals.join(", "));
    if (!result.success) {
      // A failed edge lookup reads as no links, as before batching; a
      // failed entity lookup must not silently drop requirements.
      if (rowIds.length > 0 || request.alsoGoal) {
        throw new Error(result.error || "Search answer graph query failed");
      }
      for (const id of edgeIds) this.edgesById.set(id, []);
      return {};
    }
    if (edgeIds.length > 0) {
      for (const id of edgeIds) this.edgesById.set(id, []);
      for (const [rel, from, to] of parseTriples(
        String(result.bindings.Edges),
      )) {
        const edge = {
          rel,
          from: normalizeEntityId(from),
          to: normalizeEntityId(to),
        };
        // A self-loop lands in its list twice; edgesOf drops the repeat.
        this.edgesById.get(edge.from)?.push(edge);
        this.edgesById.get(edge.to)?.push(edge);
      }
    }
    if (rowIds.length > 0) {
      this.rowLoads += rowIds.length;
      for (const id of rowIds) this.rows.set(id, null);
      for (const row of parseListOfLists(String(result.bindings.Results)).map(
        parseEntityFromList,
      ))
        this.rows.set(normalizeEntityId(text(row.id)), row);
    }
    return result.bindings;
  }
}

/** Tests that verify a scenario: `verified_by` from it or `validates` into it. */
export function scenarioTests(
  scenarioId: string,
  edges: readonly Edge[],
): string[] {
  const tests: string[] = [];
  for (const edge of edges) {
    if (edge.rel === "verified_by" && edge.from === scenarioId)
      tests.push(edge.to);
    if (edge.rel === "validates" && edge.to === scenarioId)
      tests.push(edge.from);
  }
  return tests;
}

/** Shorten to at most `maxChars` code points, ending with an ellipsis. */
export function clip(value: string, maxChars: number): string {
  const chars = Array.from(value);
  if (chars.length <= maxChars) return value;
  return `${chars.slice(0, Math.max(0, maxChars - 1)).join("")}…`;
}

type MarkdownSections = Readonly<{
  preamble: readonly string[];
  /** Each heading's lines, lowercased heading text first; first one wins. */
  sections: ReadonlyMap<string, readonly string[]>;
}>;

/** Split a Markdown body into its preamble and headed sections. */
export function markdownSections(body: string): MarkdownSections {
  const sections = new Map<string, string[]>();
  const preamble: string[] = [];
  let current: string[] = preamble;
  let fenced = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      const name = text(heading[1]).toLowerCase();
      current = [];
      if (!sections.has(name)) sections.set(name, current);
      continue;
    }
    current.push(line);
  }
  return { preamble, sections };
}

/**
 * Markdown lines as plain prose: the opening whole sentences that fit in
 * `maxChars` characters, with the closing sentence kept after an ellipsis
 * when the text is cut, or the first sentence clipped. Undefined when the
 * lines hold no prose.
 */
export function proseExcerpt(
  lines: readonly string[],
  maxChars: number = SEARCH_ANSWER_LIMITS.excerptChars,
): string | undefined {
  const prose = proseOf(lines);
  if (!prose) return undefined;
  const sentences = prose.split(/(?<=[.!?]) /);
  let excerpt = "";
  for (const sentence of sentences) {
    const next = `${excerpt} ${sentence}`.trim();
    if (excerpt !== "" && Array.from(next).length > maxChars) break;
    excerpt = next;
  }
  return excerpt === prose
    ? clip(excerpt, maxChars)
    : (withClosingSentence(sentences, maxChars) ?? clip(excerpt, maxChars));
}

/** Markdown lines as one line of plain prose, whole: nothing is cut. */
export function proseOf(lines: readonly string[]): string {
  return lines
    .map((line) =>
      line
        .replace(/^\s*(?:[-*+]|\d+[.)])\s/, "")
        .replace(/^\s*>\s?/, "")
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/\*\*|__|`/g, "")
        .trim(),
    )
    .filter((line) => !/^\|/.test(line))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * The opening sentences and the closing one, joined by an ellipsis, in at
 * most `maxChars` characters; undefined when not even one opening sentence
 * fits beside the closing one. A reason often ends on what it rests on ("for
 * now", "until"), so a cut keeps the end as well as the start.
 */
export function withClosingSentence(
  sentences: readonly string[],
  maxChars: number,
): string | undefined {
  const last = sentences[sentences.length - 1] as string;
  let head = "";
  for (const sentence of sentences.slice(0, -1)) {
    const next = `${head} ${sentence}`.trim();
    if (Array.from(`${next} … ${last}`).length > maxChars) break;
    head = next;
  }
  return head === "" ? undefined : `${head} … ${last}`;
}

/** The first non-empty section whose heading matches `pattern`. */
function namedSection(
  { sections }: MarkdownSections,
  pattern: RegExp,
): readonly string[] | undefined {
  return [...sections.entries()].find(
    ([name, lines]) => pattern.test(name) && lines.join("").trim() !== "",
  )?.[1];
}

/**
 * The opening sentences of an ADR's Decision section (falling back to
 * Rationale, then to the first prose paragraph), as plain text of at most
 * `maxChars` characters.
 */
export function adrExcerpt(
  body: string,
  maxChars: number = SEARCH_ANSWER_LIMITS.excerptChars,
): string | undefined {
  const parsed = markdownSections(body);
  const { preamble, sections } = parsed;
  const lines =
    namedSection(parsed, /^decision\b/) ??
    namedSection(parsed, /^rationale\b/) ??
    (preamble.join("").trim() !== ""
      ? preamble
      : [...sections.values()].find((section) => section.join("").trim()));
  if (!lines) return undefined;
  return proseExcerpt(lines, maxChars);
}

/**
 * Text that says the person gave no reason ("Reason not stated", the wording
 * the capture instructions ask for, usually after who asked and the source)
 * records none, wherever in the section or field it says so.
 */
const NO_REASON_STATED = /\breason\s+not\s+stated\b/i;

/**
 * A line that only records how a requirement was split or superseded
 * ("Split from REQ-…", "Superseded by …"): it says where the text came
 * from, not why the rule exists.
 */
const CHANGE_NOTE =
  /^(?:[-*+>]\s*)?(?:split from|superseded by|supersedes|replaces|replaced by)\s/i;

/** Markdown lines without the lines that are only split or supersede notes. */
export function withoutChangeNotes(lines: readonly string[]): string[] {
  return lines.filter((line) => !CHANGE_NOTE.test(line.trim()));
}

/**
 * The note for a reason shown as `shown` that holds more than that: how many
 * sentences were left out, and the call that returns it whole. Undefined when
 * `shown` is all of `lines`' prose.
 */
export function reasonCutNote(
  id: string,
  lines: readonly string[],
  shown: string,
  from: "rationale" | "why_this_changed" | "section" = "rationale",
): string | undefined {
  const prose = proseOf(lines);
  if (shown === prose) return undefined;
  const total = prose.split(/(?<=[.!?]) /).length;
  const kept = shown
    .split("…")
    .flatMap((piece) => piece.trim().split(/(?<=[.!?]) /))
    .filter((sentence) => sentence !== "").length;
  const left = Math.max(0, total - kept);
  const what =
    left === 0
      ? "a sentence is clipped"
      : `${left} more sentence${left === 1 ? "" : "s"}`;
  // A reason from the body is returned only with the body.
  const call =
    from === "rationale" ? { id } : { id, includeBody: true as const };
  return `reason cut: ${what}; kb_query ${JSON.stringify(call)} shows it whole`;
}

/** Body sections that record a reason, in the order they are tried. */
const REASON_SECTIONS = [
  [/^(?:rationale|why(?! this changed)|context)\b/, "section"],
  [/^why this changed\b/, "why_this_changed"],
] as const;

/**
 * A governing requirement's recorded reason, tried in order: its
 * `rationale` field, its Why, Rationale or Context section (the headings
 * requirement-rationale-missing reads), its "Why this changed" section, then
 * the opening of a linked ADR. Lines that only note a split or
 * supersede are skipped. `body` is the requirement's own document without
 * front matter, or null when it could not be read; `adrExcerpts` are the
 * linked current ADRs' excerpts in link order.
 */
export function requirementReason(
  row: Row,
  body: string | null,
  adrExcerpts: readonly (string | undefined)[],
): SearchAnswerReason {
  const source = reasonSource(row.origin);
  const said = source ? { said: source } : {};
  const rationale = withoutChangeNotes(text(row.rationale).split(/\r?\n/));
  const field = proseExcerpt(rationale, SEARCH_ANSWER_LIMITS.reasonChars);
  // The whole field and section are read: the excerpt may cut the words off.
  if (field && !NO_REASON_STATED.test(rationale.join(" "))) {
    const cut = reasonCutNote(text(row.id), rationale, field);
    return {
      recorded: true,
      text: field,
      ...(cut === undefined ? {} : { cut }),
      from: "rationale",
      ...said,
    };
  }
  const sections = body === null ? new Map() : markdownSections(body).sections;
  for (const [pattern, from] of REASON_SECTIONS) {
    const found = [...sections]
      .filter(([name]) => pattern.test(name))
      .map(([, lines]) => withoutChangeNotes(lines))
      .filter((lines) => !NO_REASON_STATED.test(lines.join(" ")))
      .map((lines) => ({
        lines,
        excerpt: proseExcerpt(lines, SEARCH_ANSWER_LIMITS.reasonChars),
      }))
      .find((entry) => entry.excerpt !== undefined);
    if (found?.excerpt) {
      const cut = reasonCutNote(text(row.id), found.lines, found.excerpt, from);
      return {
        recorded: true,
        text: found.excerpt,
        ...(cut === undefined ? {} : { cut }),
        from,
        ...said,
      };
    }
  }
  const adr = adrExcerpts.find((excerpt) => excerpt !== undefined);
  return adr === undefined
    ? { recorded: false }
    : { recorded: true, text: adr, from: "adr" };
}

/** A requirement's `rests_on` as stored: its non-blank strings, trimmed. */
export function assumptionList(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === "string")
        .map((entry) => entry.trim())
        .filter((entry) => entry !== "")
    : [];
}

/** Origin kinds that name who a reason came from. */
const SPEAKING_ORIGINS = new Set(["human", "agent", "import"]);

/**
 * Who a requirement's own reason came from and when, from its origin: the
 * approver, else the origin's kind, with the date the origin was recorded.
 * Undefined for a migration origin, which names no one, and for none.
 */
export function reasonSource(
  origin: unknown,
): SearchAnswerReasonSource | undefined {
  if (origin === null || typeof origin !== "object") return undefined;
  const fields = origin as Record<string, unknown>;
  const kind = text(fields.kind);
  if (!SPEAKING_ORIGINS.has(kind)) return undefined;
  const by = text(fields.approved_by).trim() || kind;
  const on = /^\d{4}-\d{2}-\d{2}/.exec(text(fields.recorded_at))?.[0];
  return on === undefined ? { by } : { by, on };
}

/**
 * A governing requirement's statement as plain text of at most
 * `statementChars` characters: its `semantic_text`, else the statement its
 * body derives (context sections left out). Undefined when neither holds
 * prose.
 */
function flatStatementOf(row: Row, body: string | null): string {
  const authored = text(row.semantic_text).trim();
  const derived =
    authored || (body === null ? "" : requirementSemanticText(body));
  return derived.replace(/\s+/g, " ");
}

export function requirementStatementOf(
  row: Row,
  body: string | null,
): string | undefined {
  const flat = flatStatementOf(row, body);
  return flat === ""
    ? undefined
    : clip(flat, SEARCH_ANSWER_LIMITS.statementChars);
}

/**
 * The note for a statement `requirementStatementOf` shortens: the `kb_query`
 * call that returns it whole (with the body when the statement derives from
 * it). Undefined when the statement is shown whole.
 */
export function requirementStatementCut(
  row: Row,
  body: string | null,
): string | undefined {
  const flat = flatStatementOf(row, body);
  if (clip(flat, SEARCH_ANSWER_LIMITS.statementChars) === flat)
    return undefined;
  const call = text(row.semantic_text).trim()
    ? { id: text(row.id) }
    : { id: text(row.id), includeBody: true as const };
  return `statement cut: kb_query ${JSON.stringify(call)} shows it whole`;
}

export async function rationaleOf(
  row: Row,
  workspaceRoot: string | undefined,
  bodies: Map<string, Promise<string | null>>,
  load: typeof loadMarkdownBody = loadMarkdownBody,
): Promise<SearchAnswerRationale> {
  const source = text(row.sourceFile) || text(row.source);
  if (!source) return brief(row);
  let excerpt: string | undefined;
  if (workspaceRoot !== undefined) {
    let body = bodies.get(source);
    if (body === undefined) {
      body = load(source, workspaceRoot);
      bodies.set(source, body);
    }
    const markdown = await body;
    excerpt = markdown ? adrExcerpt(markdown) : undefined;
  }
  return {
    ...brief(row),
    source: source.split("#", 1)[0] ?? source,
    ...(excerpt ? { excerpt } : {}),
  };
}

type RawVerdict = Readonly<{
  id?: unknown;
  error?: unknown;
  contradictions?: unknown;
  scenarios?: unknown;
  forbids?: unknown;
  inventory?: unknown;
}>;

export function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          item !== null && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

export function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((item) => normalizeEntityId(text(item))).filter(Boolean)
    : [];
}

const FEASIBILITY_UNKNOWN_TEXT: Readonly<Record<string, string>> = {
  no_assumptions:
    "expects success but assumes nothing, so its feasibility against current requirements is unknown",
  unmatched_assumption:
    "expects success but an assumption is not constrained by any current requirement, so its feasibility is unknown",
  incomparable_assumption:
    "expects success but an assumption cannot be compared with the requirement constraint (type or unit differs), so its feasibility is unknown",
  contradictory_assumptions:
    "expects success but its assumptions contradict each other, so the scenario can never happen",
  conflicting_requirements:
    "expects success but the requirements constraining it conflict with each other, so its feasibility is unknown",
  undecided_rule:
    "expects success but a rule governing it can be neither satisfied nor refuted from its assumptions, so its feasibility is unknown",
  undetermined_validity:
    "expects success but would conflict only with constraints whose validity window may not cover the scenario's time, so its feasibility is unknown",
};

/** Project the Prolog verdict of one requirement onto the answer fields. */
export function projectVerdict(
  raw: RawVerdict | undefined,
  perRequirement: number = SEARCH_ANSWER_LIMITS.perRequirement,
): {
  verdict: SearchAnswerVerdict;
  unknowns: SearchAnswerUnknown[];
  truncated: boolean;
} {
  const { omitted: _omitted, ...projected } = projectVerdictCounted(
    raw,
    perRequirement,
  );
  return projected;
}

/** `projectVerdict` with the number of witnesses and unknowns left out. */
function projectVerdictCounted(
  raw: RawVerdict | undefined,
  perRequirement: number,
): {
  verdict: SearchAnswerVerdict;
  unknowns: SearchAnswerUnknown[];
  truncated: boolean;
  omitted: number;
} {
  const detail = (value: unknown) =>
    clip(text(value), SEARCH_ANSWER_LIMITS.detailChars);
  const witnesses: SearchAnswerWitness[] = [];
  const unknowns: SearchAnswerUnknown[] = [];
  if (raw === undefined || raw.error !== undefined) {
    unknowns.push({
      kind: "verdict_unavailable",
      detail: detail(
        raw?.error !== undefined
          ? `The checks could not be evaluated for this requirement: ${text(raw.error)}`
          : "The checks could not be evaluated for this requirement.",
      ),
      entities: [],
    });
  } else {
    for (const row of records(raw.contradictions)) {
      const other = normalizeEntityId(text(row.with));
      if (text(row.status) === "contradiction") {
        witnesses.push({
          check: "domain-contradictions",
          status: "contradiction",
          ...(other ? { with: other } : {}),
          facts: strings(row.facts),
          detail: detail(row.reason),
        });
      } else {
        unknowns.push({
          kind: "contradiction_unresolved",
          detail: detail(row.reason),
          entities: [other, ...strings(row.facts)].filter(Boolean),
        });
      }
    }
    for (const row of records(raw.scenarios)) {
      const scenario = normalizeEntityId(text(row.scenario));
      const outcome = text(row.outcome);
      if (outcome === "infeasible") {
        const forbidding = normalizeEntityId(text(row.requirement));
        witnesses.push({
          check: "scenario-feasibility",
          status: "infeasible",
          ...(forbidding ? { with: forbidding } : {}),
          scenario,
          facts: [...strings(row.assumed), ...strings(row.fact)],
          detail: detail(row.reason),
        });
      } else if (outcome === "unknown") {
        const reason = text(row.reason);
        unknowns.push({
          kind: "feasibility_unknown",
          detail: detail(
            `${scenario} ${FEASIBILITY_UNKNOWN_TEXT[reason] ?? `has unknown feasibility (${reason})`}`,
          ),
          entities: [scenario, ...strings(row.facts)],
        });
      }
    }
    for (const row of records(raw.forbids)) {
      witnesses.push({
        check: "scenario-feasibility",
        status: "infeasible",
        scenario: normalizeEntityId(text(row.scenario)),
        facts: [...strings(row.assumed), ...strings(row.fact)],
        detail: detail(row.reason),
      });
    }
    const inventory = records([raw.inventory])[0];
    if (inventory !== undefined) {
      for (const claim of records(inventory.unresolved)) {
        unknowns.push({
          kind: "unresolved_proposition",
          detail: detail(`${text(claim.status)}: ${text(claim.claim)}`),
          entities: [],
        });
      }
      if (text(inventory.status) === "missing") {
        unknowns.push({
          kind: "analysis_incomplete",
          detail:
            "The requirement's clause ledger (semantic inventory) is missing or incomplete, so contradiction analysis cannot cover all of its clauses.",
          entities: [],
        });
      }
    }
  }
  // Contradictions are collected first, so they already lead the
  // witnesses: they block regardless of scenarios.
  const status: SearchAnswerVerdict["status"] = witnesses.some(
    (witness) => witness.status === "contradiction",
  )
    ? "contradiction"
    : witnesses.length > 0
      ? "infeasible"
      : unknowns.length > 0
        ? "unknown"
        : "none";
  return {
    verdict: { status, witnesses: witnesses.slice(0, perRequirement) },
    unknowns: unknowns.slice(0, perRequirement),
    truncated:
      witnesses.length > perRequirement || unknowns.length > perRequirement,
    omitted:
      Math.max(0, witnesses.length - perRequirement) +
      Math.max(0, unknowns.length - perRequirement),
  };
}

const UNKNOWN_PROCEDURE = /existence_error|[Uu]nknown procedure|does not exist/;

/** A missing binding is not JSON, so it throws like a malformed one. */
export function decodeJsonBinding(raw: string | undefined): unknown {
  let parsed: unknown = JSON.parse(String(raw));
  if (typeof parsed === "string") parsed = JSON.parse(parsed);
  return parsed;
}

type VerdictPayload = Readonly<{
  requirements?: unknown;
  scope?: { snapshotId?: unknown; syncedAt?: unknown };
}>;

/**
 * Rows the answer still needs plus the verdicts of the governing
 * requirements, sharing one round trip while the discovery module is loaded;
 * otherwise the module is loaded first. A verdict that cannot be computed
 * leaves the answer standing with `verdict_unavailable` unknowns.
 */
export async function fetchVerdicts(
  prolog: Pick<PrologPort, "query">,
  graph: AnswerGraph,
  rowIds: readonly string[],
  reqIds: readonly string[],
): Promise<VerdictPayload | undefined> {
  const goal = `discovery:search_answer_verdicts_json([${reqIds.map((id) => `'${escapeAtom(id)}'`).join(",")}], JsonString)`;
  try {
    const bindings = await graph.fetch({ rows: rowIds, alsoGoal: goal });
    return decodeJsonBinding(bindings.JsonString) as VerdictPayload;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await graph.fetch({ rows: rowIds });
    if (!UNKNOWN_PROCEDURE.test(message)) return undefined;
  }
  return runOperationJsonQuery<VerdictPayload>(
    prolog as PrologPort,
    "discovery.pl",
    goal,
    // rationale: the label only names the lookup in its error, which is
    // discarded here: a verdict that cannot be computed is no verdict.
    // Stryker disable next-line StringLiteral
    "Search answer verdicts",
  ).catch(() => undefined);
}

/**
 * The rows the answer still needs plus the schemas of the predicate facts
 * among `factIds`, in one round trip. A schema lookup the engine cannot run
 * leaves the rows loaded and every ask positional.
 */
export async function fetchFactSchemas(
  graph: AnswerGraph,
  factIds: readonly string[],
  request: Readonly<{ edges: readonly string[]; rows: readonly string[] }>,
): Promise<Map<string, PredicateFactSchema>> {
  if (factIds.length === 0) {
    await graph.fetch(request);
    return new Map();
  }
  try {
    const bindings = await graph.fetch({
      ...request,
      alsoGoal: factSchemasGoal(factIds),
    });
    return parseFactSchemas(bindings.Schemas);
  } catch {
    await graph.fetch(request);
    return new Map();
  }
}

/**
 * A fact as the requested detail shows it. Without `fields: "full"` a fact
 * keeps its typed claim and drops `ask`, default `"active"` status, and the
 * `title` when `claim` already states the proposition.
 */
export function factAtDetail<T extends SearchAnswerFact>(
  fact: T,
  detail: SearchAnswerOptions["detail"],
): T {
  if (detail !== "summary") return fact;
  const { ask: _ask, status, title, ...rest } = fact;
  return {
    ...rest,
    ...(status && status !== "active" ? { status } : {}),
    ...(rest.claim === undefined && title !== undefined ? { title } : {}),
  } as T;
}

export async function buildSearchAnswer(
  prolog: Pick<PrologPort, "query">,
  matches: readonly IntentSearchMatch[],
  options: SearchAnswerOptions & { readonly detail: "summary" },
): Promise<CompactSearchAnswer>;
export async function buildSearchAnswer(
  prolog: Pick<PrologPort, "query">,
  matches: readonly IntentSearchMatch[],
  options?: SearchAnswerOptions & { readonly detail?: "full" },
): Promise<SearchAnswer>;
export async function buildSearchAnswer(
  prolog: Pick<PrologPort, "query">,
  matches: readonly IntentSearchMatch[],
  options?: SearchAnswerOptions,
): Promise<SearchAnswer | CompactSearchAnswer>;
export async function buildSearchAnswer(
  prolog: Pick<PrologPort, "query">,
  matches: readonly IntentSearchMatch[],
  options: SearchAnswerOptions = {},
): Promise<SearchAnswer | CompactSearchAnswer> {
  const limits = SEARCH_ANSWER_LIMITS;
  const graph = new AnswerGraph(prolog, limits.entityLoads);
  const seeds = matches.slice(0, limits.seeds);
  // `governingCut` is true when a governing requirement was left out or its
  // statement or reason shortened; `dropped` counts evidence left out.
  let governingCut = false;
  let dropped = Math.max(0, matches.length - limits.seeds);
  const seedIds = seeds.map((match) => text(match.entity.id));
  // Search rows are projected without fact_kind or approved_by, so the
  // matched entities' own rows are loaded with their edges: notes are told
  // apart from rules, and a matched exception keeps its approver. A match
  // the store no longer holds keeps its search row.
  await graph.fetch({ edges: seedIds, rows: seedIds });
  for (const match of seeds)
    if (graph.row(text(match.entity.id)) === null) graph.seed(match.entity);
  const seedEdges = graph.edgesOf(seedIds);

  // Candidate requirements: matched requirements first, then requirements
  // that own a matched scenario, test, symbol or fact.
  const candidates = new Map<string, { score: number; via: string }>();
  const propose = (owner: string, score: number, via: string) => {
    const previous = candidates.get(owner);
    if (!previous || previous.score < score)
      candidates.set(owner, { score, via });
  };
  const observations: SearchAnswerEntity[] = [];
  const ungoverned: SearchAnswerUngoverned[] = [];
  const rationaleRows = new Map<string, Row>();
  // A matched test may verify a scenario rather than a requirement; its
  // targets are resolved to their governing requirements after the loop.
  const testTargets: { id: string; score: number; targets: string[] }[] = [];
  // A matched fact that no requirement grounds may be the assumption of a
  // requirement's scenario, such as its failure side; it is resolved through
  // that scenario after the loop.
  const assumedFacts: { id: string; score: number; scenarios: string[] }[] = [];
  for (const [index, match] of seeds.entries()) {
    const id = text(match.entity.id);
    const entity = graph.row(id) ?? match.entity;
    const type = text(entity.type || match.entity.type);
    if (type === "req") {
      if (!candidates.has(id))
        candidates.set(id, { score: match.score, via: "matched" });
      continue;
    }
    if (type === "adr") {
      if (!SUPERSEDED_ADR_STATUSES.has(text(entity.status)))
        rationaleRows.set(id, entity);
      continue;
    }
    if (type === "fact") {
      // A bootstrap provenance stub records only where an entry came from;
      // it is not a note about the topic. The tag sits on the search row
      // (the projected row carries no tags).
      if (isProvenanceStub(match.entity)) continue;
      const kind = text(entity.fact_kind);
      if (kind === "observation" || kind === "meta") {
        observations.push(brief(entity));
        continue;
      }
    }
    const owners = owningRequirements(id, type, seedEdges);
    if (type === "test") {
      testTargets.push({ id, score: match.score, targets: owners });
      continue;
    }
    if (type === "fact" && owners.length === 0) {
      const scenarios = assumedScenarioIds(id, seedEdges);
      if (scenarios.length > 0) {
        assumedFacts.push({
          id,
          score: match.score,
          scenarios,
        });
        continue;
      }
    }
    if (owners.length === 0 && ["fact", "scenario", "symbol"].includes(type)) {
      // A fact's claim and ask are filled in once its schema is known.
      if (ungoverned.length < limits.ungoverned)
        ungoverned.push({ ...brief(entity), type, rank: index + 1 });
      else dropped += 1;
      continue;
    }
    for (const owner of owners)
      propose(owner, match.score * 0.9, `${type} ${id}`);
  }
  const byScore = () =>
    [...candidates.entries()]
      .sort(([, left], [, right]) => right.score - left.score)
      .map(([id]) => id);
  const targetIds = unique([
    ...testTargets.flatMap((test) => test.targets),
    ...assumedFacts.flatMap((fact) => fact.scenarios),
  ]);
  // Test targets and the candidates found so far share one round trip.
  await graph.fetch({
    edges: [...targetIds, ...byScore()],
    rows: byScore(),
  });
  const targetEdges = graph.edgesOf(targetIds);
  for (const test of testTargets) {
    if (test.targets.length === 0) {
      const row = graph.row(test.id);
      const rank = seedIds.indexOf(test.id) + 1;
      if (row !== null && ungoverned.length < limits.ungoverned)
        ungoverned.push({ ...brief(row), type: "test", rank });
      else if (row !== null) dropped += 1;
      continue;
    }
    for (const lifted of liftTestTargets(test.id, test.targets, targetEdges)) {
      propose(
        lifted.owner,
        test.score * (lifted.twoHop ? 0.85 : 0.9),
        lifted.via,
      );
    }
  }

  for (const fact of assumedFacts) {
    const owners = liftAssumedFact(fact.id, fact.scenarios, targetEdges);
    if (owners.length === 0) {
      const row = graph.row(fact.id);
      const rank = seedIds.indexOf(fact.id) + 1;
      if (row !== null && ungoverned.length < limits.ungoverned)
        ungoverned.push({ ...brief(row), type: "fact", rank });
      else if (row !== null) dropped += 1;
      continue;
    }
    for (const { owner, via } of owners) propose(owner, fact.score * 0.85, via);
  }

  // A matched requirement that was superseded points at what governs now:
  // follow the chain so the replacement is a candidate too. Every candidate
  // so far is on the first frontier, so its supersedes edges are read there;
  // an empty frontier fetches nothing.
  // A replacement is only proposed for a predecessor that matched about as
  // well as the best candidate: a weak match on an old requirement says
  // little about its replacement, which would otherwise fill a free slot.
  const supersededBy = new Map<string, string>(
    Object.entries(options.supersededBy ?? {}),
  );
  let frontier = byScore();
  const pullFloor =
    Math.max(...[...candidates.values()].map((entry) => entry.score)) *
    SUCCESSOR_PULL_RATIO;
  for (let hop = 0; hop < 3; hop += 1) {
    await graph.fetch({ edges: frontier, rows: frontier });
    for (const edge of graph.edgesOf(frontier))
      if (edge.rel === "supersedes") supersededBy.set(edge.to, edge.from);
    const next: string[] = [];
    // Every frontier id is a candidate: the first frontier lists them and
    // each later one holds the replacements just added.
    for (const id of frontier) {
      const replacement = supersededBy.get(id);
      if (replacement === undefined) continue;
      const source = candidates.get(id) as { score: number; via: string };
      if (source.score < pullFloor) continue;
      if (!candidates.has(replacement)) {
        candidates.set(replacement, {
          score: source.score * 0.95,
          via: `supersedes ${id}`,
        });
        next.push(replacement);
      }
    }
    frontier = next;
  }
  // A replacement found on the last hop still needs its row and links, and
  // a replacement that was itself superseded must not read as current. An
  // empty frontier fetches nothing.
  await graph.fetch({ edges: frontier, rows: frontier });
  for (const edge of graph.edgesOf(frontier))
    if (edge.rel === "supersedes") supersededBy.set(edge.to, edge.from);

  type Chosen = { id: string; entity: Row; score: number; via: string };
  const chosen: Chosen[] = [];
  const notGoverning: SearchAnswerNotGoverning[] = [];
  // A closed requirement reached through a matched fact, scenario or test
  // ranks as a matched one does: below a current requirement reached as
  // well. A matched one already carries the factor from the search.
  for (const [id, candidate] of candidates) {
    const entity = graph.row(id);
    if (entity && candidate.via !== "matched" && isClosedRequirement(entity))
      candidate.score *= CLOSED_REQUIREMENT_FACTOR;
  }
  const ordered = [...candidates.entries()].sort(
    ([leftId, left], [rightId, right]) =>
      right.score - left.score || compareCodeUnits(leftId, rightId),
  );
  for (const [id, candidate] of ordered) {
    const entity = graph.row(id);
    if (!entity || text(entity.type || "req") !== "req") continue;
    const replacement = supersededBy.get(id);
    if (
      replacement !== undefined ||
      !CURRENT_REQ_STATUSES.has(text(entity.status))
    ) {
      if (notGoverning.length < limits.notGoverning)
        notGoverning.push({
          ...brief(entity),
          ...(replacement !== undefined ? { supersededBy: replacement } : {}),
        });
      else dropped += 1;
      continue;
    }
    if (chosen.length >= limits.governing) {
      governingCut = true;
      continue;
    }
    chosen.push({ id, entity, ...candidate });
  }

  // What each governing requirement links to, from the edges fetched above.
  const firstOf = (ids: readonly string[]) => {
    const distinct = unique(ids);
    dropped += Math.max(0, distinct.length - limits.perRequirement);
    return distinct.slice(0, limits.perRequirement);
  };
  const plans = chosen.map((req) => {
    const edges = graph.edgesOf([req.id]);
    const from = (rel: string) =>
      edges
        .filter((edge) => edge.rel === rel && edge.from === req.id)
        .map((edge) => edge.to);
    const into = (rel: string) =>
      edges
        .filter((edge) => edge.rel === rel && edge.to === req.id)
        .map((edge) => edge.from);
    const scenarioIds = unique(from("specified_by"));
    const traversed = firstOf(scenarioIds);
    // A fact the question matched comes first, then the facts that ground a
    // clause (requires_*) before the subject a requirement constrains: the
    // subject's key is already part of each grounding fact's claim.
    const linked = unique(
      edges
        .filter((edge) => FACT_LINKS.has(edge.rel) && edge.from === req.id)
        .sort(
          (left, right) => factRank(left, seedIds) - factRank(right, seedIds),
        )
        .map((edge) => edge.to),
    );
    dropped += Math.max(0, linked.length - limits.factsPerRequirement);
    return {
      req,
      facts: linked.slice(0, limits.factsPerRequirement),
      factsOmitted: Math.max(0, linked.length - limits.factsPerRequirement),
      scenarios: traversed,
      directTests: unique([...from("verified_by"), ...into("validates")]),
      related: firstOf([...from("relates_to"), ...into("relates_to")]),
      predecessors: unique(from("supersedes")).slice(0, MAX_PREDECESSORS),
      exceptions: firstOf(into("exempts")),
    };
  });
  // The schemas of the linked and ungoverned predicate facts share this
  // round trip, so each fact's ask can name its key arguments.
  const factIds = unique([
    ...ungoverned.filter((entry) => entry.type === "fact").map((e) => e.id),
    ...plans.flatMap((plan) => plan.facts),
  ]);
  const schemas = await fetchFactSchemas(graph, factIds, {
    edges: plans.flatMap((plan) => plan.scenarios),
    rows: plans.flatMap((plan) => [
      ...plan.facts,
      ...plan.scenarios,
      ...plan.related,
      ...plan.predecessors,
      ...plan.exceptions,
      ...plan.directTests.slice(0, limits.perRequirement),
    ]),
  });
  // Tests linked to the requirement itself come first, then tests that
  // verify one of its scenarios; a test reached both ways counts as direct.
  const testVias = plans.map((plan) => {
    const testVia = new Map<string, string>();
    for (const testId of plan.directTests) testVia.set(testId, "direct");
    const verification = graph.edgesOf(plan.scenarios);
    for (const scenarioId of plan.scenarios)
      for (const testId of scenarioTests(scenarioId, verification))
        if (!testVia.has(testId)) testVia.set(testId, scenarioId);
    return testVia;
  });
  const testIds = testVias.map((testVia) => firstOf([...testVia.keys()]));
  const verdicts = await fetchVerdicts(
    prolog,
    graph,
    testIds.flat(),
    chosen.map((req) => req.id),
  );
  const verdictById = new Map<string, RawVerdict>(
    records(verdicts?.requirements).map((row) => [
      normalizeEntityId(text(row.id)),
      row,
    ]),
  );

  const detailed = <T extends SearchAnswerFact>(fact: T): T =>
    factAtDetail(fact, options.detail);
  const bodies = new Map<string, Promise<string | null>>();
  const rowsOf = (ids: readonly string[]) =>
    ids.map((id) => graph.row(id)).filter((row): row is Row => row !== null);
  const bodyOf = (source: string): Promise<string | null> => {
    let body = bodies.get(source);
    if (body === undefined) {
      body =
        options.workspaceRoot === undefined
          ? Promise.resolve(null)
          : loadMarkdownBody(source, options.workspaceRoot);
      bodies.set(source, body);
    }
    return body;
  };
  const excerptOf = async (row: Row): Promise<string | undefined> => {
    const source = text(row.sourceFile) || text(row.source);
    const body = source ? await bodyOf(source) : null;
    return body ? adrExcerpt(body) : undefined;
  };
  const governing: SearchAnswerRequirement[] = [];
  for (const [index, plan] of plans.entries()) {
    const { req } = plan;
    const adrRows = rowsOf(plan.related).filter(
      (row) =>
        text(row.type) === "adr" &&
        !SUPERSEDED_ADR_STATUSES.has(text(row.status)),
    );
    for (const adr of adrRows) rationaleRows.set(text(adr.id), adr);
    const projected = projectVerdictCounted(
      verdictById.get(req.id),
      limits.perRequirement,
    );
    dropped += projected.omitted;
    const testVia = testVias[index] as Map<string, string>;
    const ownSource = text(req.entity.source);
    const ownBody = ownSource ? await bodyOf(ownSource) : null;
    const why = requirementReason(
      req.entity,
      ownBody,
      await Promise.all(adrRows.map(excerptOf)),
    );
    const statement = requirementStatementOf(req.entity, ownBody);
    const statementCut = requirementStatementCut(req.entity, ownBody);
    if (statementCut !== undefined || (why.recorded && why.cut !== undefined))
      governingCut = true;
    const entityBrief = brief(req.entity);
    const restsOn = assumptionList(req.entity.rests_on);
    const closedRests = stillRestedOn(
      restsOn,
      rowsOf(plan.predecessors)
        .filter(
          (row) =>
            text(row.status) === "closed" ||
            !CURRENT_REQ_STATUSES.has(text(row.status)),
        )
        .map((row) => ({
          id: text(row.id),
          restsOn: assumptionList(row.rests_on),
        })),
    );
    const earlierReasons: EarlierReason[] = [];
    for (const row of rowsOf(plan.predecessors)) {
      const source = text(row.source);
      const reason = requirementReason(
        row,
        source ? await bodyOf(source) : null,
        [],
      );
      earlierReasons.push({
        id: text(row.id),
        // A reason read here keeps its text; `cut` says when it is not whole.
        ...(reason.recorded ? { reason: reason.text as string } : {}),
        ...(reason.recorded && reason.cut !== undefined
          ? { cut: reason.cut }
          : {}),
      });
    }
    // Keys in reading order: id, title, statement and reason open the entry.
    governing.push({
      id: entityBrief.id,
      title: entityBrief.title,
      ...(statement === undefined ? {} : { statement }),
      ...(statementCut === undefined ? {} : { statementCut }),
      why,
      // Only a requirement in a current status governs, so one is always set.
      status: text(req.entity.status),
      ...(entityBrief.firmness === undefined
        ? {}
        : { firmness: entityBrief.firmness }),
      score: req.score,
      via: req.via,
      ...(restsOn.length > 0 ? { restsOn } : {}),
      ...(closedRests.length > 0 ? { stillRestedOn: closedRests } : {}),
      ...(earlierReasons.length > 0 ? { earlierReasons } : {}),
      facts: rowsOf(plan.facts).map((fact) =>
        detailed({
          ...brief(fact),
          ...factDetail(fact, schemas.get(text(fact.id))),
        }),
      ),
      ...(plan.factsOmitted > 0
        ? { moreFacts: moreFactsOf(req.id, plan.factsOmitted) }
        : {}),
      scenarios: rowsOf(plan.scenarios).map(brief),
      tests: rowsOf(testIds[index] as string[]).map((row) => ({
        ...brief(row),
        via: testVia.get(text(row.id)) as string,
      })),
      adrs: adrRows.map(brief),
      verdict: projected.verdict,
      exceptions: rowsOf(plan.exceptions).map((row) => {
        const approvedBy = text(row.approved_by).trim();
        return { ...brief(row), ...(approvedBy ? { approvedBy } : {}) };
      }),
      unknowns: projected.unknowns,
    });
  }

  // A requirement that no longer governs still says why it did: its recorded
  // reason, or that none is recorded, so the answer never has to guess.
  for (const [index, entry] of notGoverning.entries()) {
    // Every entry was listed from a row the graph holds.
    const row = graph.row(entry.id) as Row;
    const source = text(row.source);
    const reason = requirementReason(
      row,
      source ? await bodyOf(source) : null,
      [],
    );
    notGoverning[index] = {
      ...entry,
      reason: reason.recorded
        ? `${reason.text as string}${reason.cut === undefined ? "" : ` (${reason.cut})`}`
        : REASON_NOT_RECORDED,
    };
  }

  const rationaleList = [...rationaleRows.values()];
  dropped += Math.max(0, rationaleList.length - limits.rationale);
  dropped += Math.max(0, observations.length - limits.observations);
  const rationale = await Promise.all(
    rationaleList
      .slice(0, limits.rationale)
      .map((row) => rationaleOf(row, options.workspaceRoot, bodies)),
  );
  const scope: SearchAnswerScope = {
    branch: options.branch ?? null,
    snapshotId: text(verdicts?.scope?.snapshotId) || "unknown",
    syncedAt:
      typeof verdicts?.scope?.syncedAt === "string"
        ? verdicts.scope.syncedAt
        : null,
    ...(options.syncState !== undefined
      ? { syncState: options.syncState }
      : {}),
    ...(options.staleReasonCount !== undefined
      ? { staleReasonCount: options.staleReasonCount }
      : {}),
  };
  // An unlinked predicate fact that disagrees with a governing requirement's
  // fact on the same key arguments names that fact, so the answer says which
  // one decides instead of leaving the agent to find the pair.
  const governingFacts = plans.flatMap((plan) =>
    rowsOf(plan.facts).map((fact) => ({ fact, requirement: plan.req.id })),
  );
  const negativePathOf = new Map(
    seeds.map((match) => [text(match.entity.id), match.negativePath] as const),
  );
  const markNegativePath = (
    entry: SearchAnswerUngoverned,
  ): SearchAnswerUngoverned => {
    const marker = negativePathOf.get(entry.id);
    return marker === undefined
      ? entry
      : {
          ...entry,
          title: negativePathTitle(entry.title ?? entry.claim ?? entry.id),
          negativePath: marker,
        };
  };
  const ungovernedAnswer: SearchAnswerUngoverned[] = ungoverned
    .map((entry) => {
      const row = entry.type === "fact" ? graph.row(entry.id) : null;
      if (row === null) return entry;
      const schema = schemas.get(entry.id);
      const entryDetail = detailed({
        ...brief(row),
        ...factDetail(row, schema),
        type: entry.type,
        rank: entry.rank,
      });
      const holder = governingFacts.find(({ fact }) =>
        disagreeingPredicateFacts(row, fact, schema),
      );
      if (holder === undefined) return entryDetail;
      const factId = text(holder.fact.id);
      const { claim } = factDetail(holder.fact, schemas.get(factId));
      return {
        ...entryDetail,
        overriddenBy: {
          fact: factId,
          requirement: holder.requirement,
          ...(claim ? { claim } : {}),
        },
      };
    })
    .map(markNegativePath)
    .sort((left, right) => left.rank - right.rank);
  const answer: SearchAnswer = {
    governing,
    truncated: governingCut,
    droppedEvidence: dropped + (graph.truncated ? 1 : 0),
    version: "kibi.search-answer.v1",
    rationale,
    notGoverning,
    observations: observations.slice(0, limits.observations),
    ungoverned: ungovernedAnswer,
    scope,
    note: answerNote(
      governing.length,
      ungovernedAnswer,
      options.staleWarningNote,
      options.ambiguous === true,
      options.detail,
    ),
  };
  const fitted = fitSearchAnswer(answer, limits.maxBytes);
  return options.detail === "summary" ? compactSearchAnswer(fitted) : fitted;
}

/**
 * The digest's name for the governing list: when the top matches are close,
 * the requirements in it are candidates, not confirmed to govern.
 */
export function governingLabel(
  ambiguous: boolean,
  governingCount: number,
): string {
  return ambiguous && governingCount > 0
    ? "Candidate requirements, not confirmed to govern"
    : "Governing";
}

/** The one line of why guidance a summary answer keeps. */
export const SUMMARY_WHY_NOTE =
  "Answer why from why; where why.recorded is false, say no reason is recorded and supply none. Links are discovery, not proof.";

/**
 * How to read the layer. When the top-ranked match is owned by no
 * requirement, the note says so first: the governing list, if any, came from
 * lower-ranked matches and is not the top match's requirement.
 */
export function answerNote(
  governingCount: number,
  ungoverned: readonly SearchAnswerUngoverned[],
  staleWarningNote?: string,
  ambiguous = false,
  detail?: SearchAnswerOptions["detail"],
): string {
  const staleLead = staleWarningNote ? `${staleWarningNote} ` : "";
  // A close ranking reaches look-alikes and neighbours as easily as the rule
  // that applies, so the list is not presented as settled.
  const candidates =
    ambiguous && governingCount > 0
      ? "The top matches are close, so the governing list holds candidates, not requirements confirmed to govern this change: read each statement and keep only those about the code being changed. "
      : "";
  const top = ungoverned.find((entry) => entry.rank === 1);
  const lead =
    top === undefined
      ? ""
      : `The top-ranked match ${top.id} (${top.type}) is linked to no requirement${governingCount === 0 ? "" : "; the governing requirements below were reached through lower-ranked matches"}. `;
  // A fact no requirement links records something seen, not a decision. An
  // agent comparing it with a governing requirement's fact on the same
  // tuple must not weigh the two as equals.
  const ungovernedFact = ungoverned.some((entry) => entry.type === "fact")
    ? "A fact in ungoverned is linked to no requirement, so it decides nothing: where it disagrees with a governing requirement's fact, the governing fact holds. "
    : "";
  const overridden = ungoverned
    .flatMap((entry) =>
      entry.overriddenBy === undefined
        ? []
        : [
            `${entry.overriddenBy.fact} of ${entry.overriddenBy.requirement}${entry.overriddenBy.claim ? ` (${entry.overriddenBy.claim})` : ""} holds over ${entry.id}${entry.claim ? ` (${entry.claim})` : ""}. `,
          ],
    )
    .join("");
  const situational =
    staleLead + candidates + lead + ungovernedFact + overridden;
  if (governingCount === 0) {
    return `${situational}No current requirement matched or owns a matched entity. Absence here is not evidence that nothing governs the change; refine the query or pass sourceLocations.`;
  }
  // Summary answers keep one line of the why guidance: it is the only
  // per-result reminder for hosts that never see the tool description.
  if (detail === "summary") return `${situational}${SUMMARY_WHY_NOTE}`;
  return `${situational}Governing requirements are current requirements matched by the query or linked to a matched entity. Answer a question about why a requirement is what it is from its why: quote the recorded reason; where why.recorded is false, say that no reason is recorded and do not supply one. Links are discovery, not proof. A verdict lists the contradiction and scenario-feasibility witnesses that name the requirement; none means no check named it, not that it is proven. Use kb_check and kb_coverage for consistency and proof status.`;
}

export function byteSize(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value));
}

function clipTitle<T extends { readonly title?: string }>(
  entity: T,
  chars: number,
): T {
  return entity.title === undefined
    ? entity
    : { ...entity, title: clip(entity.title, chars) };
}

const collapseSpace = (text: string): string =>
  text.replace(/\s+/g, " ").trim();

/**
 * True when the statement opens with the title, so the title is shown by the
 * statement and need not be said twice.
 */
export function statementOpensWithTitle(
  title: string,
  statement: string | undefined,
): boolean {
  const opening = collapseSpace(title);
  return (
    statement !== undefined &&
    opening !== "" &&
    collapseSpace(statement).startsWith(opening)
  );
}

function dropActiveStatus<T extends SearchAnswerEntity>(entity: T): T {
  if (entity.status !== "active") return entity;
  const { status: _status, ...rest } = entity;
  return rest as T;
}

/**
 * Omit empty lists and default-valued fields from a summary search answer so
 * the wire payload carries only signal. `fields: "full"` keeps every field.
 */
export function compactSearchAnswer(answer: SearchAnswer): CompactSearchAnswer {
  const governing: CompactSearchAnswerRequirement[] = answer.governing.map(
    (req) => {
      const {
        id,
        title,
        status,
        firmness,
        facts,
        scenarios,
        tests,
        adrs,
        verdict,
        exceptions,
        unknowns,
        statement,
        statementCut,
        why,
        ...base
      } = req;
      const compactScenarios = scenarios.map(dropActiveStatus);
      const keepVerdict =
        verdict.status !== "none" || verdict.witnesses.length > 0;
      return {
        id,
        ...(statementOpensWithTitle(title, statement) ? {} : { title }),
        ...(statement === undefined ? {} : { statement }),
        ...(statementCut === undefined ? {} : { statementCut }),
        why,
        ...base,
        ...(status && status !== "open" ? { status } : {}),
        ...(firmness && firmness !== "default" ? { firmness } : {}),
        ...(facts.length > 0 ? { facts } : {}),
        ...(compactScenarios.length > 0 ? { scenarios: compactScenarios } : {}),
        ...(tests.length > 0 ? { tests } : {}),
        ...(adrs.length > 0 ? { adrs } : {}),
        ...(keepVerdict ? { verdict } : {}),
        ...(exceptions.length > 0 ? { exceptions } : {}),
        ...(unknowns.length > 0 ? { unknowns } : {}),
      };
    },
  );
  return {
    governing,
    ...(answer.truncated ? { truncated: true } : {}),
    ...(answer.droppedEvidence > 0
      ? { droppedEvidence: answer.droppedEvidence }
      : {}),
    version: answer.version,
    ...(answer.rationale.length > 0 ? { rationale: answer.rationale } : {}),
    ...(answer.notGoverning.length > 0
      ? { notGoverning: answer.notGoverning }
      : {}),
    ...(answer.observations.length > 0
      ? { observations: answer.observations }
      : {}),
    ...(answer.ungoverned.length > 0 ? { ungoverned: answer.ungoverned } : {}),
    scope: answer.scope,
    ...(answer.note.length > 0 ? { note: answer.note } : {}),
  };
}

function clipRationale<T extends SearchAnswerRationale>(
  entity: T,
  chars: number,
): T {
  const clipped = clipTitle(entity, chars);
  return entity.excerpt === undefined
    ? clipped
    : {
        ...clipped,
        excerpt: clip(entity.excerpt, SEARCH_ANSWER_LIMITS.excerptChars),
      };
}

function withoutExcerpt<T extends SearchAnswerRationale>(entity: T): T {
  const { excerpt: _excerpt, ...rest } = entity;
  return rest as T;
}

/** Where a linked fact of a governing requirement sorts in its list. */
export function factRank(edge: Edge, seedIds: readonly string[]): number {
  const matched = seedIds.indexOf(edge.to);
  if (matched >= 0) return matched;
  return seedIds.length + (edge.rel === "constrains" ? 1 : 0);
}

/** The facts an answer left out of a governing requirement, and the ask. */
export function moreFactsOf(
  requirementId: string,
  count: number,
): { count: number; ask: string } {
  return { count, ask: `kb_query(${JSON.stringify({ id: requirementId })})` };
}

/**
 * What each governing requirement gives up first, in order, once the look-alike
 * rows, observations and ADR excerpts are gone: its tests, scenarios,
 * exceptions and extra facts. Its other evidence follows, the requirement's id,
 * title, statement and reason never before it.
 */
const REQUIREMENT_TRIM_ORDER = [
  "tests",
  "scenarios",
  "exceptions",
  "facts",
  "adrs",
  "unknowns",
] as const;

/** The answer with `change` applied, `dropped` evidence entries counted. */
function counted(
  answer: SearchAnswer,
  change: Partial<SearchAnswer>,
  { dropped = 0, governingCut = false } = {},
): SearchAnswer {
  return {
    ...answer,
    ...change,
    droppedEvidence: answer.droppedEvidence + dropped,
    truncated: answer.truncated || governingCut,
  };
}

function withGoverning(
  answer: SearchAnswer,
  index: number,
  change: (req: SearchAnswerRequirement) => SearchAnswerRequirement,
  counts?: { dropped?: number; governingCut?: boolean },
): SearchAnswer {
  const governing = [...answer.governing];
  governing[index] = change(governing[index] as SearchAnswerRequirement);
  return counted(answer, { governing }, counts);
}

/** Indexes of the governing requirements, the last (least relevant) first. */
function lastFirst(answer: SearchAnswer): number[] {
  return Array.from({ length: answer.governing.length }, (_, i) => i).reverse();
}

/**
 * Remove one piece of evidence from a search answer, and say whether there
 * was one; evidence goes before anything a governing requirement says. In
 * order: a look-alike row (`ungoverned`), a superseded row (`notGoverning`),
 * an observation, an ADR excerpt, then each governing requirement's tests,
 * scenarios, exceptions and extra facts (last requirement first), then its
 * other evidence (linked ADRs, unknowns, the ADR digest, earlier reasons,
 * verdict witnesses). Each piece removed is counted in `droppedEvidence`; the
 * answer is not marked truncated.
 */
export function trimEvidenceStep(answer: SearchAnswer): SearchAnswer | null {
  for (const side of ["ungoverned", "notGoverning", "observations"] as const) {
    if (answer[side].length > 0)
      return counted(
        answer,
        { [side]: answer[side].slice(0, -1) },
        { dropped: 1 },
      );
  }
  for (let index = answer.rationale.length - 1; index >= 0; index -= 1) {
    const entry = answer.rationale[index] as SearchAnswerRationale;
    if (entry.excerpt === undefined) continue;
    const rationale = [...answer.rationale];
    rationale[index] = withoutExcerpt(entry);
    return counted(answer, { rationale }, { dropped: 1 });
  }
  for (const own of REQUIREMENT_TRIM_ORDER) {
    for (const index of lastFirst(answer)) {
      const req = answer.governing[index] as SearchAnswerRequirement;
      if (req[own].length === 0) continue;
      return withGoverning(
        answer,
        index,
        (held) => ({
          ...held,
          [own]: held[own].slice(0, -1),
          ...(own === "facts"
            ? {
                moreFacts: moreFactsOf(
                  held.id,
                  (held.moreFacts?.count ?? 0) + 1,
                ),
              }
            : {}),
        }),
        { dropped: 1 },
      );
    }
  }
  if (answer.rationale.length > 0)
    return counted(
      answer,
      { rationale: answer.rationale.slice(0, -1) },
      { dropped: 1 },
    );
  for (const index of lastFirst(answer)) {
    const req = answer.governing[index] as SearchAnswerRequirement;
    for (const own of ["earlierReasons", "stillRestedOn"] as const) {
      const held = req[own];
      if (held === undefined) continue;
      return withGoverning(
        answer,
        index,
        (found) => {
          const { [own]: _own, ...rest } = found;
          return rest;
        },
        { dropped: held.length },
      );
    }
    if (req.verdict.witnesses.length > 0)
      return withGoverning(
        answer,
        index,
        (found) => ({
          ...found,
          verdict: {
            ...found.verdict,
            witnesses: found.verdict.witnesses.slice(0, -1),
          },
        }),
        { dropped: 1 },
      );
  }
  return null;
}

/**
 * Cut what a governing requirement says, once no evidence is left, one step
 * at a time and last requirement first: a reason becomes the marker naming
 * the `kb_query` call that shows it whole; then a statement goes; then long
 * titles and `via` lines are clipped; then a whole requirement is left out.
 * A reason, statement or requirement cut marks the answer truncated.
 */
export function trimGoverningStep(answer: SearchAnswer): SearchAnswer | null {
  const order = lastFirst(answer);
  for (const index of order) {
    const req = answer.governing[index] as SearchAnswerRequirement;
    if (!req.why.recorded || req.why.text === undefined) continue;
    const { text: _text, cut: _cut, recorded, ...rest } = req.why;
    const why = {
      recorded,
      cut: `reason cut to fit the answer; kb_query ${JSON.stringify(
        rest.from === "rationale"
          ? { id: req.id }
          : { id: req.id, includeBody: true },
      )} shows it whole`,
      ...rest,
    };
    return withGoverning(answer, index, (held) => ({ ...held, why }), {
      governingCut: true,
    });
  }
  for (const index of order) {
    if (
      (answer.governing[index] as SearchAnswerRequirement).statement ===
      undefined
    )
      continue;
    return withGoverning(
      answer,
      index,
      (held) => {
        const {
          statement: _statement,
          statementCut: _statementCut,
          ...rest
        } = held;
        return rest;
      },
      { governingCut: true },
    );
  }
  const titleChars = SEARCH_ANSWER_LIMITS.titleChars;
  for (const index of order) {
    const req = answer.governing[index] as SearchAnswerRequirement;
    const clippedReq = {
      ...clipTitle(req, titleChars),
      via: clip(req.via, titleChars),
    };
    if (clippedReq.title === req.title && clippedReq.via === req.via) continue;
    return withGoverning(answer, index, () => clippedReq);
  }
  if (answer.governing.length === 0) return null;
  return counted(
    answer,
    { governing: answer.governing.slice(0, -1) },
    { governingCut: true },
  );
}

/**
 * Hold the whole answer under `maxBytes`. A governing requirement is never
 * cut before what merely relates to it: long evidence titles and details are
 * clipped, then `trimEvidenceStep` removes evidence until the answer fits,
 * and only when the governing requirements' id, title, statement and reason
 * alone exceed the budget does `trimGoverningStep` cut them (reasons, then
 * statements, then titles, then whole requirements, last first).
 *
 * `droppedEvidence` counts what was left out of the evidence; `truncated`
 * is set only when a governing statement or reason was shortened or a
 * governing requirement was left out. A verdict keeps its `status` when its
 * witnesses are dropped.
 */
export function fitSearchAnswer(
  answer: SearchAnswer,
  maxBytes: number = SEARCH_ANSWER_LIMITS.maxBytes,
): SearchAnswer {
  if (byteSize(answer) <= maxBytes) return answer;
  const detailChars = SEARCH_ANSWER_LIMITS.detailChars;
  const titleChars = SEARCH_ANSWER_LIMITS.titleChars;
  const clipAll = <T extends { readonly title?: string }>(rows: readonly T[]) =>
    rows.map((row) => clipTitle(row, titleChars));
  // Evidence is clipped before any of it is dropped; a governing
  // requirement's own title, statement and reason are not touched here.
  let current = counted(answer, {
    governing: answer.governing.map((req) => ({
      ...req,
      facts: clipAll(req.facts),
      scenarios: clipAll(req.scenarios),
      tests: clipAll(req.tests),
      adrs: clipAll(req.adrs),
      verdict: {
        ...req.verdict,
        witnesses: req.verdict.witnesses.map((witness) => ({
          ...witness,
          detail: clip(witness.detail, detailChars),
        })),
      },
      exceptions: clipAll(req.exceptions),
      unknowns: req.unknowns.map((unknown) => ({
        ...unknown,
        detail: clip(unknown.detail, detailChars),
      })),
    })),
    rationale: answer.rationale.map((adr) => clipRationale(adr, titleChars)),
    notGoverning: clipAll(answer.notGoverning),
    observations: clipAll(answer.observations),
    ungoverned: clipAll(answer.ungoverned),
  });
  while (byteSize(current) > maxBytes) {
    const next = trimEvidenceStep(current) ?? trimGoverningStep(current);
    if (next === null) break;
    current = next;
  }
  return current;
}

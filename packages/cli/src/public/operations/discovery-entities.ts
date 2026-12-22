import { OperationError } from "../../cli-errors.js";
import {
  escapeAtomContent,
  normalizeEntityId,
  parseAtomList,
  parseEntityFromBinding,
  parseEntityFromList,
  parseListOfLists,
} from "../../prolog/codec.js";
import type {
  PrologEntityQueryInput,
  PrologEntityQueryResult,
  PrologPort,
  PrologSearchQueryInput,
  PrologSearchQueryResult,
} from "./runtime-types.js";

export type EntityQueryInput = {
  readonly type?: string;
  readonly id?: string;
  readonly tags?: readonly string[];
  readonly sourceFile?: string;
  /** Page size for index-backed queries; bounds each query's output. */
  readonly limit?: number;
  readonly offset?: number;
  /**
   * Proof selection only needs the contract. Omit receipt histories so a
   * campaign does not page every full test entity.
   */
  readonly projection?: "proof_contract";
};

export const VALID_ENTITY_TYPES = [
  "req",
  "scenario",
  "test",
  "adr",
  "flag",
  "event",
  "symbol",
  "fact",
] as const;

export function validateEntityType(type?: string): void {
  if (type && !VALID_ENTITY_TYPES.some((candidate) => candidate === type)) {
    throw new OperationError(
      "VALIDATION_FAILED",
      `Invalid type '${type}'. Valid types: ${VALID_ENTITY_TYPES.join(", ")}. Use a single type value, or omit this parameter to query all entities.`,
      false,
    );
  }
}

/**
 * Proof campaign selection must not materialize every contracted test in a
 * single Prolog result. The specialized projection excludes receipt histories
 * and returns one bounded page at a time.
 */
export const PROOF_CONTRACT_PAGE_SIZE = 100;

export function buildEntityGoal(input: EntityQueryInput): string {
  const { type, id, tags, sourceFile } = input;
  if (type === "test" && input.projection === "proof_contract") {
    const idTerm = id ? `some('${escapeAtomContent(id)}')` : "none";
    const limit = input.limit ?? PROOF_CONTRACT_PAGE_SIZE;
    const offset = input.offset ?? 0;
    return `kb_query_proof_contracts(${idTerm},${limit},${offset},Results)`;
  }
  if (sourceFile) {
    const safeSource = escapeAtomContent(sourceFile);
    if (type) {
      const safeType = escapeAtomContent(type);
      return `findall([Id,'${safeType}',Props], (kb_entities_in_source('${safeSource}', SourceIds), member(Id, SourceIds), kb_entity(Id, '${safeType}', Props)), Results)`;
    }
    return `findall([Id,Type,Props], (kb_entities_in_source('${safeSource}', SourceIds), member(Id, SourceIds), kb_entity(Id, Type, Props)), Results)`;
  }
  if (id && type) {
    const safeId = escapeAtomContent(id);
    const safeType = escapeAtomContent(type);
    return `findall(['${safeId}','${safeType}',Props], kb_entity('${safeId}', '${safeType}', Props), Results)`;
  }
  if (id) {
    const safeId = escapeAtomContent(id);
    return `findall(['${safeId}',Type,Props], kb_entity('${safeId}', Type, Props), Results)`;
  }
  if (tags && tags.length > 0) {
    const tagTerms = tags.map((tag) => `'${escapeAtomContent(tag)}'`).join(",");
    if (type) {
      const safeType = escapeAtomContent(type);
      return `findall([Id,'${safeType}',Props], (member(Tag, [${tagTerms}]), kb_entities_by_tag(Tag, TagIds), member(Id, TagIds), kb_entity(Id, '${safeType}', Props)), Results)`;
    }
    return `findall([Id,Type,Props], (member(Tag, [${tagTerms}]), kb_entities_by_tag(Tag, TagIds), member(Id, TagIds), kb_entity(Id, Type, Props)), Results)`;
  }
  if (type) {
    const safeType = escapeAtomContent(type);
    if (input.limit !== undefined) {
      const offset = input.offset ?? 0;
      return `kb_query_entities('${safeType}', none, [], none, ${input.limit}, ${offset}, Results, Count, Consumed)`;
    }
    return `findall([Id,'${safeType}',Props], kb_entity(Id, '${safeType}', Props), Results)`;
  }
  return "findall([Id,Type,Props], kb_entity(Id, Type, Props), Results)";
}

/**
 * Rows per `kb_query_entities` request. Full entities carry receipt
 * histories, so a caller-sized page (up to 100k rows) is split into bounded
 * requests and concatenated; the reported count is the total match count.
 * `kb_query_entities` also stops a page at a byte budget below the bounded
 * Prolog output, so a chunk may hold fewer rows than asked; the next chunk
 * continues after the rows received.
 */
export const ENTITY_QUERY_CHUNK_SIZE = 200;

/**
 * Full test entities carry their receipt histories, which only grow. Callers
 * that must see every full entity of a type page through the indexed query so
 * no single Prolog answer can approach the bounded output capacity.
 */
const FULL_ENTITY_PAGE_SIZE = ENTITY_QUERY_CHUNK_SIZE;

export async function loadEntitiesPaged(
  prolog: Pick<PrologPort, "query">,
  type: (typeof VALID_ENTITY_TYPES)[number],
  pageSize: number = FULL_ENTITY_PAGE_SIZE,
): Promise<Record<string, unknown>[]> {
  if (!Number.isInteger(pageSize) || pageSize <= 0) {
    throw new Error("loadEntitiesPaged pageSize must be a positive integer");
  }
  const entities: Record<string, unknown>[] = [];
  for (let offset = 0; ; ) {
    const page = await readEntityPage(prolog, {
      type,
      limit: pageSize,
      offset,
    });
    entities.push(...page.entities);
    // A page is short at the end of the matches, at the page byte budget or
    // over an id without an entity; the ids it consumed and the match count
    // tell which.
    const consumed = page.consumed ?? page.entities.length;
    offset += consumed;
    if (
      consumed === 0 ||
      (page.count === undefined
        ? page.entities.length < pageSize
        : offset >= page.count)
    ) {
      break;
    }
  }
  return dedupeEntities(entities);
}

/** One entity goal's rows and, when the goal reports one, the match count. */
async function readEntityPage(
  prolog: Pick<PrologPort, "query">,
  input: EntityQueryInput,
): Promise<{
  entities: Record<string, unknown>[];
  count?: number;
  consumed?: number;
}> {
  const queryResult = await prolog.query(buildEntityGoal(input));
  if (!queryResult.success) {
    throw new Error(queryResult.error || "Query failed with unknown error");
  }
  const resultsBinding = queryResult.bindings.Results;
  const resultBinding = queryResult.bindings.Result;
  if (resultsBinding) {
    const count = Number.parseInt(String(queryResult.bindings.Count), 10);
    const consumed = Number.parseInt(String(queryResult.bindings.Consumed), 10);
    return {
      entities: parseListOfLists(resultsBinding).map(parseEntityFromList),
      ...(Number.isFinite(count) ? { count } : {}),
      ...(Number.isFinite(consumed) ? { consumed } : {}),
    };
  }
  return {
    entities: resultBinding ? [parseEntityFromBinding(resultBinding)] : [],
  };
}

export async function loadEntities(
  prolog: Pick<PrologPort, "query">,
  input: EntityQueryInput,
): Promise<Record<string, unknown>[]> {
  validateEntityType(input.type);
  const readPage = async (
    pageInput: EntityQueryInput,
  ): Promise<Record<string, unknown>[]> =>
    (await readEntityPage(prolog, pageInput)).entities;

  let entities: Record<string, unknown>[];
  if (
    input.type === "test" &&
    input.projection === "proof_contract" &&
    input.id === undefined &&
    input.limit === undefined &&
    input.offset === undefined
  ) {
    entities = [];
    for (let offset = 0; ; offset += PROOF_CONTRACT_PAGE_SIZE) {
      const page = await readPage({
        ...input,
        limit: PROOF_CONTRACT_PAGE_SIZE,
        offset,
      });
      entities.push(...page);
      if (page.length < PROOF_CONTRACT_PAGE_SIZE) break;
    }
  } else {
    entities = await readPage(input);
  }
  if (input.tags && input.tags.length > 0) {
    const requested = new Set(input.tags.map((tag) => tag.trim()));
    entities = entities.filter((entity) => {
      const tags = entity.tags;
      return (
        Array.isArray(tags) &&
        tags.some((tag) => requested.has(String(tag).trim()))
      );
    });
  }
  return dedupeEntities(entities);
}

export function paginateResults<T>(
  results: readonly T[],
  limit = 100,
  offset = 0,
): T[] {
  return results.slice(offset, offset + limit);
}

/**
 * Page size for index-backed search candidate fetches. Each page is one
 * Prolog query, so a fixed page size substantially bounds each response and
 * fixes the observed large-KB output overflow; it is a practical bound, not
 * a byte-size guarantee for arbitrarily large individual entity payloads.
 */
export const SEARCH_CANDIDATE_PAGE_SIZE = 500;

function isPrologOutputOverflow(error: unknown): boolean {
  return error instanceof Error && error.message.includes("ENOBUFS");
}

export async function loadSearchCandidates(
  prolog: Pick<PrologPort, "searchEntities"> &
    Partial<Pick<PrologPort, "query">>,
  input: {
    readonly query: string;
    readonly type?: string;
    readonly maxCandidates?: number;
  },
  signal?: AbortSignal,
): Promise<Record<string, unknown>[]> {
  // Call through the port property, never via a detached local: EngineClient
  // searchEntities depends on `this` (this.command), and the PrologPort
  // contract does not promise a pre-bound method. Ports without the indexed
  // engine method run the same bounded Prolog search through `query`.
  const readPage = (
    page: PrologSearchQueryInput,
  ): Promise<PrologSearchQueryResult> => {
    if (prolog.searchEntities) return prolog.searchEntities(page, signal);
    const query = prolog.query;
    if (query === undefined) return Promise.resolve({ entities: [], count: 0 });
    return searchEntitiesViaQuery(
      { query: (goal, querySignal) => query.call(prolog, goal, querySignal) },
      page,
      signal,
    );
  };
  return readCandidatePages(readPage, input);
}

/**
 * Projected candidate rows for every entity (optionally of one type, and
 * optionally only those whose source contains `sourceFile`), in id order,
 * bounded by `maxCandidates`. For semantic discovery that has no lexical
 * token to pre-filter candidates, and for source-located search.
 */
export async function listSearchCandidates(
  prolog: Pick<PrologPort, "query">,
  input: {
    readonly type?: string;
    readonly sourceFile?: string;
    readonly maxCandidates: number;
  },
  signal?: AbortSignal,
): Promise<Record<string, unknown>[]> {
  const type = input.type ? `'${escapeAtomContent(input.type)}'` : "none";
  const source =
    input.sourceFile !== undefined
      ? `, '${escapeAtomContent(input.sourceFile)}'`
      : "";
  return readCandidatePages(
    (page) =>
      readRowsAndCount(
        prolog,
        `kb_list_search_candidates(${type}${source}, ${page.limit}, ${page.offset}, Rows, Count)`,
        "Search candidate listing failed",
        signal,
      ),
    // rationale: the listing goal reads no query text
    // Stryker disable next-line StringLiteral
    { query: "", maxCandidates: input.maxCandidates },
  );
}

async function readCandidatePages(
  readPage: (page: PrologSearchQueryInput) => Promise<PrologSearchQueryResult>,
  input: {
    readonly query: string;
    readonly type?: string;
    readonly maxCandidates?: number;
  },
): Promise<Record<string, unknown>[]> {
  const maxCandidates = input.maxCandidates ?? Number.POSITIVE_INFINITY;
  const candidates: Record<string, unknown>[] = [];
  let offset = 0;
  let total = Number.POSITIVE_INFINITY;
  let pageSize = SEARCH_CANDIDATE_PAGE_SIZE;
  while (offset < total && candidates.length < maxCandidates) {
    let page: PrologSearchQueryResult;
    try {
      page = await readPage({
        query: input.query,
        ...(input.type !== undefined ? { type: input.type } : {}),
        limit: pageSize,
        offset,
      });
    } catch (error) {
      // A page of unusually large rows can still exceed the bounded Prolog
      // output. Halve the page and retry the same offset; the smaller size is
      // kept for the rest of the scan. Only a single row that overflows on its
      // own is a real failure.
      if (pageSize > 1 && isPrologOutputOverflow(error)) {
        // A page size above one halves to at least one.
        pageSize = Math.floor(pageSize / 2);
        continue;
      }
      throw error;
    }
    if (page.entities.length === 0) break;
    candidates.push(...page.entities);
    total = page.count;
    offset += page.entities.length;
  }
  return Number.isFinite(maxCandidates)
    ? candidates.slice(0, maxCandidates)
    : candidates;
}

function searchEntitiesViaQuery(
  prolog: Pick<PrologPort, "query">,
  input: PrologSearchQueryInput,
  signal?: AbortSignal,
): Promise<PrologSearchQueryResult> {
  const type = input.type ? `'${escapeAtomContent(input.type)}'` : "none";
  return readRowsAndCount(
    prolog,
    `kb_search_entities(${type}, '${escapeAtomContent(input.query)}', ${input.limit}, ${input.offset}, Rows, Count)`,
    "Indexed search candidate query failed",
    signal,
  );
}

async function readRowsAndCount(
  prolog: Pick<PrologPort, "query">,
  goal: string,
  errorLabel: string,
  signal?: AbortSignal,
): Promise<PrologEntityQueryResult> {
  const result = await prolog.query(goal, signal);
  if (!result.success) {
    // Same message as the engine client's indexed methods, so both surfaces
    // report a failure identically.
    throw new Error(result.error ?? errorLabel);
  }
  const entities = result.bindings.Rows
    ? parseListOfLists(result.bindings.Rows).map(parseEntityFromList)
    : [];
  const count = Number.parseInt(result.bindings.Count ?? "0", 10);
  const consumed = Number.parseInt(String(result.bindings.Consumed), 10);
  return {
    entities,
    count: Number.isFinite(count) ? count : entities.length,
    ...(Number.isFinite(consumed) ? { consumed } : {}),
  };
}

export async function queryEntityChunks(
  readChunk: (
    input: PrologEntityQueryInput,
  ) => Promise<PrologEntityQueryResult>,
  input: PrologEntityQueryInput,
): Promise<PrologEntityQueryResult> {
  const entities: Record<string, unknown>[] = [];
  let count = 0;
  let first = true;
  let sawConsumed = false;
  // Matched ids passed so far: an id without an entity is passed, not
  // returned, and a page ends early at its byte budget.
  let passed = 0;
  while (first || entities.length < input.limit) {
    const chunk = await readChunk({
      ...input,
      limit: Math.min(ENTITY_QUERY_CHUNK_SIZE, input.limit - entities.length),
      offset: input.offset + passed,
    });
    if (first) count = chunk.count;
    first = false;
    entities.push(...chunk.entities);
    if (chunk.consumed !== undefined) sawConsumed = true;
    const consumed = chunk.consumed ?? chunk.entities.length;
    passed += consumed;
    if (consumed === 0 || input.offset + passed >= chunk.count) break;
  }
  return sawConsumed ? { entities, count, consumed: passed } : { entities, count };
}

/** Bounded `kb_query_entities` paging for ports without the engine method. */
export function queryEntitiesViaQuery(
  prolog: Pick<PrologPort, "query">,
  input: PrologEntityQueryInput,
  signal?: AbortSignal,
): Promise<PrologEntityQueryResult> {
  const atom = (value: string | undefined) =>
    value === undefined ? "none" : `'${escapeAtomContent(value)}'`;
  const tags = `[${(input.tags ?? []).map((tag) => `'${escapeAtomContent(tag)}'`).join(",")}]`;
  return queryEntityChunks(
    (chunk) =>
      readRowsAndCount(
        prolog,
        `kb_query_entities(${atom(chunk.type)}, ${atom(chunk.id)}, ${tags}, ${atom(chunk.sourceFile)}, ${chunk.limit}, ${chunk.offset}, Rows, Count, Consumed)`,
        "Indexed entity query failed",
        signal,
      ),
    input,
  );
}

/** Every entity id, without materializing entity properties. */
export async function loadEntityIds(
  prolog: Pick<PrologPort, "query">,
): Promise<string[]> {
  const result = await prolog.query("kb_entity_ids(Ids)");
  if (!result.success) {
    throw new Error(
      `Entity id enumeration failed: ${result.error ?? "Unknown error"}`,
    );
  }
  return parseAtomList(result.bindings.Ids ?? "").map(normalizeEntityId);
}

type RequirementText = { id: string; title: string; semanticText: string };

/**
 * Id, title and semantic text of every current requirement (open,
 * in_progress, closed and the legacy active/approved statuses, not superseded),
 * in id order. Projected rows only: semantic inventories and other large
 * properties stay in the store.
 */
export async function loadCurrentRequirementTexts(
  prolog: Pick<PrologPort, "query">,
): Promise<RequirementText[]> {
  const result = await prolog.query("findall(R, kb:current_req(R), Ids)");
  if (!result.success) {
    throw new Error(
      `Current requirement enumeration failed: ${result.error ?? "Unknown error"}`,
    );
  }
  const ids = parseAtomList(result.bindings.Ids ?? "").map(normalizeEntityId);
  const rows = await loadEntityRows(prolog, ids, [
    "id",
    "title",
    "semantic_text",
  ]);
  // Rows are unique by id once other types are left out.
  const byId = new Map(
    rows
      .filter((row) => row.type === "req")
      // Every parsed row of a type carries its id.
      .map((row) => ({
        id: row.id as string,
        title: typeof row.title === "string" ? row.title : "",
        semanticText:
          typeof row.semantic_text === "string" ? row.semantic_text : "",
      }))
      .filter((row) => row.id !== "")
      .map((row) => [row.id, row] as const),
  );
  return [...byId.keys()].sort().map((id) => byId.get(id) as RequirementText);
}

/**
 * Properties a projected entity row keeps: what intent ranking, result
 * summaries and the search answer layer read. Large structured properties
 * (receipt histories, proof contracts, semantic inventories, rule IR) are
 * left in the store, as for search candidate rows.
 */
export const ENTITY_ROW_KEYS = [
  "id",
  "title",
  "status",
  "priority",
  "severity",
  "owner",
  "tags",
  "source",
  "sourceFile",
  "sourceLine",
  "sourceColumn",
  "sourceEndLine",
  "sourceEndColumn",
  "source_line",
  "source_end_line",
  "updated_at",
  "created_at",
  "semantic_text",
  "text_ref",
  "fact_kind",
  "expects",
  "approved_by",
  "approval_ref",
] as const;

/** Upper bound on ids per batched row query, so one answer stays bounded. */
export const ENTITY_ROW_BATCH_LIMIT = 200;

export function entityRowsGoal(
  ids: readonly string[],
  keys: readonly string[] = ENTITY_ROW_KEYS,
): string {
  const idList = ids.map((id) => `'${escapeAtomContent(id)}'`).join(",");
  const keyList = keys.map((key) => `'${escapeAtomContent(key)}'`).join(",");
  return `findall([Id,Type,Row], (member(Id, [${idList}]), kb_entity(Id, Type, Props), findall(Key=Value, (member(Key=Value, Props), memberchk(Key, [${keyList}])), Row)), Results)`;
}

/**
 * Projected rows for several entities in one Prolog query, in place of one
 * `loadEntities({ id })` round trip per entity. Unknown ids are skipped.
 */
export async function loadEntityRows(
  prolog: Pick<PrologPort, "query">,
  ids: readonly string[],
  keys: readonly string[] = ENTITY_ROW_KEYS,
): Promise<Record<string, unknown>[]> {
  const unique = [...new Set(ids.filter((id) => id.length > 0))];
  const rows: Record<string, unknown>[] = [];
  for (let start = 0; start < unique.length; start += ENTITY_ROW_BATCH_LIMIT) {
    const batch = unique.slice(start, start + ENTITY_ROW_BATCH_LIMIT);
    const result = await prolog.query(entityRowsGoal(batch, keys));
    if (!result.success) {
      throw new Error(result.error || "Entity row query failed");
    }
    rows.push(
      // A missing binding reads as text that holds no rows.
      ...parseListOfLists(String(result.bindings.Results)).map(
        parseEntityFromList,
      ),
    );
  }
  return dedupeEntities(rows);
}

/**
 * Replace projected search candidates with complete entities, one bounded
 * query per entity. Used only for the final result page when a caller asks
 * for full entity bodies.
 */
export async function reloadFullEntities<
  TMatch extends { readonly entity: Record<string, unknown> },
>(
  prolog: Pick<PrologPort, "query">,
  matches: readonly TMatch[],
): Promise<TMatch[]> {
  const reloaded: TMatch[] = [];
  for (const match of matches) {
    const id = String(match.entity.id ?? "");
    const type = match.entity.type;
    const [full] = id
      ? await loadEntities(prolog, {
          id,
          ...(typeof type === "string" ? { type } : {}),
        })
      : [];
    reloaded.push(full ? { ...match, entity: full } : match);
  }
  return reloaded;
}

export function dedupeEntities(
  entities: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  const seen = new Set<string>();
  return entities.filter((entity) => {
    const key = JSON.stringify([entity.type, entity.id]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

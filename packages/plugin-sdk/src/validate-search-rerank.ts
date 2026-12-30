import {
  SEARCH_CONFIDENCE_BANDS,
  SEARCH_RERANK_DEFAULT_LIMIT,
  SEARCH_RERANK_MAX_CANDIDATES,
  type SearchConfidence,
  type SearchRerankResult,
  type SearchRerankV1,
} from "./capabilities/search-rerank.js";
import { PluginValidationError } from "./validation-error.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0)
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      `${field} must be a non-empty string`,
    );
  return value.trim();
}

function failResult(message: string): never {
  throw new PluginValidationError("INVALID_CAPABILITY_RESULT", message);
}

/** A searchRerank capability exposes an id, a model, rerank() and status(). */
export function validateSearchRerank(value: unknown): SearchRerankV1 {
  if (
    !isRecord(value) ||
    typeof value.rerank !== "function" ||
    typeof value.status !== "function"
  )
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "searchRerank must expose rerank() and status()",
    );
  const limit = value.limit;
  if (
    limit !== undefined &&
    !(
      Number.isInteger(limit) &&
      (limit as number) >= 1 &&
      (limit as number) <= SEARCH_RERANK_MAX_CANDIDATES
    )
  )
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      `searchRerank.limit must be a whole number from 1 to ${SEARCH_RERANK_MAX_CANDIDATES}`,
    );
  return {
    ...(limit === undefined ? {} : { limit: limit as number }),
    id: requireString(value.id, "searchRerank.id"),
    model: requireString(value.model, "searchRerank.model"),
    rerank: (value.rerank as SearchRerankV1["rerank"]).bind(value),
    status: (value.status as SearchRerankV1["status"]).bind(value),
  };
}

/** Every candidate once, and none past the provider's limit moved. */
function requireOrder(
  order: unknown,
  candidateIds: readonly string[],
  limit: number,
): string[] {
  const allowed = new Set(candidateIds);
  if (
    !Array.isArray(order) ||
    order.length !== candidateIds.length ||
    new Set(order).size !== order.length ||
    !order.every((id) => allowed.has(id as string))
  )
    failResult("searchRerank order must name every candidate exactly once");
  if (candidateIds.some((id, at) => at >= limit && order[at] !== id))
    failResult(
      `searchRerank order must leave every candidate after the first ${limit} in place`,
    );
  return order as string[];
}

/**
 * Validate a rerank result against the candidates that were sent: an ordering
 * must name each of them exactly once, so a provider cannot add or drop one,
 * and may reorder only the first `limit`. A `kept` result has the order that
 * was sent, whatever it names.
 */
export function validateSearchRerankResult(
  value: unknown,
  candidateIds: readonly string[],
  limit: number = SEARCH_RERANK_DEFAULT_LIMIT,
): SearchRerankResult {
  if (!isRecord(value)) failResult("searchRerank result must be an object");
  if (value.state === "unavailable") {
    if (typeof value.reason !== "string")
      failResult("an unavailable searchRerank result must give a reason");
    return { state: "unavailable", reason: value.reason };
  }
  if (value.state !== "reranked" && value.state !== "kept")
    failResult("searchRerank result has an unknown state");
  const order =
    value.state === "kept"
      ? [...candidateIds]
      : requireOrder(value.order, candidateIds, limit);
  const confidence = value.confidence;
  if (
    confidence !== undefined &&
    !SEARCH_CONFIDENCE_BANDS.includes(confidence as SearchConfidence)
  )
    failResult("searchRerank confidence is not a known band");
  return {
    state: value.state,
    order,
    ...(confidence === undefined
      ? {}
      : { confidence: confidence as SearchConfidence }),
  };
}

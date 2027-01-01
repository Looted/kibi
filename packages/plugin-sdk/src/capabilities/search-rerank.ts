/**
 * kibi.search-rerank.v1 — reorders the leading decision cards of kb_search.
 *
 * After its word and meaning rankings are fused, the host hands the provider
 * the best candidates (their texts and ranking signals, never file paths).
 * The provider returns them in a new order and may label how confident the
 * answer is. A provider never adds, drops or invents a candidate, and never
 * enters a check.
 */

/** Most candidates a host hands a provider in one call. */
export const SEARCH_RERANK_MAX_CANDIDATES = 30 as const;

/** Leading candidates a provider may reorder when it declares no limit. */
export const SEARCH_RERANK_DEFAULT_LIMIT = 10 as const;

export interface SearchRerankCandidate {
  readonly id: string;
  /** Title, statement and linked context, already capped by the host. */
  readonly text: string;
  /** The first-stage fused score. */
  readonly score: number;
  /** Share of the question's weight the candidate's words cover, 0 to 1. */
  readonly coverage: number;
  readonly scope: "in" | "unscoped" | "distant" | "other";
  readonly nearFile: boolean;
  readonly superseded: boolean;
  /** Ids of the decisions folded into this card. */
  readonly folded?: readonly string[];
  /** The host gave it a leading place for its meaning alone. */
  readonly injected?: boolean;
  /**
   * Its place in the meaning ranking, from 1, and the share of a score its
   * scope and status keep.
   */
  readonly vector?: Readonly<{ rank: number; factor: number }>;
}

/** A requirement of the knowledge base, as a provider calibrates on it. */
export interface SearchRerankRequirement {
  readonly id: string;
  readonly title: string;
  readonly statement: string;
  readonly status: string;
  /** Subject keys of the subject facts it constrains. */
  readonly subjects: readonly string[];
  /** Ids of the requirements it supersedes. */
  readonly supersedes: readonly string[];
  /** Workspace-relative files of the symbols that implement it. */
  readonly sourceFiles: readonly string[];
}

export interface SearchRerankInput {
  readonly query: string;
  /** Best first, as the first stage ranked them. */
  readonly candidates: readonly SearchRerankCandidate[];
  /**
   * The decision closest in meaning is outside the leading cards, so even a
   * clear first stage should be read again.
   */
  readonly contested?: boolean;
  /** Changes whenever the searched knowledge base changes. */
  readonly corpusFingerprint: string;
  /**
   * Every requirement of the knowledge base, for providers that calibrate
   * themselves against it.
   */
  requirements(): readonly SearchRerankRequirement[];
  /** Absolute path of the workspace the knowledge base describes. */
  readonly workspaceRoot: string;
  /**
   * Files the search is about, as the caller named them: relative to the
   * workspace root or absolute. A provider ignores any outside the root.
   */
  readonly contextPaths?: readonly string[];
  /**
   * Files with uncommitted edits in the workspace, relative to its root, read
   * on the first call and the same on later ones. Evidence for a label beside
   * `contextPaths`; not named by the caller.
   */
  editedPaths?(): Promise<readonly string[]>;
}

/** The name of the lowest confidence band. */
export const SEARCH_CONFIDENCE_LOW_BAND = "low confidence" as const;

/** An advisory label of the answer. It never hides or drops a result. */
export const SEARCH_CONFIDENCE_BANDS = [
  "governing",
  "weak",
  SEARCH_CONFIDENCE_LOW_BAND,
] as const;
export type SearchConfidence = (typeof SEARCH_CONFIDENCE_BANDS)[number];

export type SearchRerankResult =
  | {
      /**
       * `reranked`: the provider's model ordered them; `kept`: left as is, and
       * the host ignores `order`.
       */
      readonly state: "reranked" | "kept";
      /** Every supplied candidate id, once each. */
      readonly order: readonly string[];
      readonly confidence?: SearchConfidence;
    }
  | { readonly state: "unavailable"; readonly reason: string };

export interface SearchRerankStatus {
  readonly state:
    | "ready"
    | "model-missing"
    | "runtime-missing"
    | "downloading"
    | "runtime-unavailable"
    | "disabled";
  readonly detail?: string;
}

export interface SearchRerankV1 {
  readonly id: string;
  /** Provider model id copied onto provenance stamps. */
  readonly model: string;
  /**
   * How many leading candidates the provider may reorder, up to
   * SEARCH_RERANK_MAX_CANDIDATES; SEARCH_RERANK_DEFAULT_LIMIT without it. An
   * order that moves a candidate past the limit is refused.
   */
  readonly limit?: number;
  rerank(input: SearchRerankInput): Promise<SearchRerankResult>;
  status(): Promise<SearchRerankStatus>;
}

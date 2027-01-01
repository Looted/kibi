/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import {
  type PluginProviderStamp,
  type SearchRerankInput,
  type SearchRerankResult,
  type SearchRerankV1,
  validateSearchRerankResult,
} from "@getkibi/plugin-sdk";

import {
  type SemanticClassifierDiagnostic,
  diagnosticFromError,
} from "./compose-semantic-classifier.js";
import { allowsExternalSearchRerank } from "./external-allowlist.js";
import type { CapabilityModeResolution } from "./registry.js";

export type ComposedSearchRerank = Readonly<{
  /** The provider's answer when it ran and ordered or labelled the cards. */
  result?: Exclude<SearchRerankResult, { state: "unavailable" }>;
  /** Stamp of the provider that answered. */
  stamp?: PluginProviderStamp;
  diagnostics: readonly SemanticClassifierDiagnostic[];
}>;

/** A provider that does not answer within the deadline counts as failed. */
class SearchRerankTimeout extends Error {
  readonly code = "timeout";
  constructor(ms: number) {
    super(`search rerank provider did not answer within ${ms} ms`);
  }
}

/** A first call in a process loads the model before it scores. */
export const SEARCH_RERANK_TIMEOUT_MS = 10_000;

/**
 * Ask the replace provider to order the candidates. An unavailable provider
 * is silent; a failing or late one gives a diagnostic. Either way the search
 * keeps its own order.
 */
export async function composeSearchRerank(
  resolution: CapabilityModeResolution<SearchRerankV1>,
  input: SearchRerankInput,
  operationName: string,
  timeoutMs = SEARCH_RERANK_TIMEOUT_MS,
): Promise<ComposedSearchRerank> {
  const binding = resolution.replace;
  if (!binding || !allowsExternalSearchRerank(operationName))
    return { diagnostics: [] };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = validateSearchRerankResult(
      await Promise.race([
        binding.capability.rerank(input),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new SearchRerankTimeout(timeoutMs)),
            timeoutMs,
          );
        }),
      ]),
      input.candidates.map((candidate) => candidate.id),
      binding.capability.limit,
    );
    if (result.state === "unavailable") return { diagnostics: [] };
    return { result, stamp: binding.stamp, diagnostics: [] };
  } catch (error) {
    return { diagnostics: [diagnosticFromError(binding, error)] };
  } finally {
    clearTimeout(timer);
  }
}

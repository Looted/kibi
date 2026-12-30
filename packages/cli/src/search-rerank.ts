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

import type {
  PluginProviderStamp,
  SearchConfidence,
  SearchRerankV1,
} from "@getkibi/plugin-sdk";

import type { DecisionReranker, MeaningRanker } from "./decision-search.js";
import { composeSearchRerank } from "./plugins/compose-search-rerank.js";
import type { SemanticClassifierDiagnostic } from "./plugins/compose-semantic-classifier.js";
import type { CapabilityModeResolution } from "./plugins/registry.js";

/** queryAnalysis.rerank: what the reranker did with a search's cards. */
export type SearchRerankAnalysis = Readonly<{
  provider?: PluginProviderStamp;
  /** Whether the provider's model ordered the leading cards. */
  applied: boolean;
  /** Advisory label of the answer, on its first page. */
  confidence?: SearchConfidence;
  diagnostics?: readonly SemanticClassifierDiagnostic[];
}>;

/**
 * A decision reranker over the configured provider. `analysis()` is undefined
 * unless the provider reordered the cards, labelled them or failed, so an
 * answer it did not touch reads as before.
 */
export function providerDecisionReranker(
  resolution: CapabilityModeResolution<SearchRerankV1>,
  probeMeaning: MeaningRanker,
): DecisionReranker & {
  analysis(confidence?: SearchConfidence): SearchRerankAnalysis | undefined;
} {
  let report: SearchRerankAnalysis | undefined;
  return {
    probeMeaning,
    async rerank(input) {
      const composed = await composeSearchRerank(
        resolution,
        input,
        "kb_search",
      );
      const applied = composed.result?.state === "reranked";
      if (
        applied ||
        composed.result?.confidence !== undefined ||
        composed.diagnostics.length > 0
      )
        report = {
          ...(composed.stamp ? { provider: composed.stamp } : {}),
          applied,
          ...(composed.diagnostics.length > 0
            ? { diagnostics: composed.diagnostics }
            : {}),
        };
      return composed.result;
    },
    analysis(confidence) {
      return report && confidence ? { ...report, confidence } : report;
    },
  };
}

/** The sentence a search answer's text adds for its confidence label. */
export function searchConfidenceNote(
  confidence: SearchConfidence | undefined,
): string {
  return confidence === undefined
    ? ""
    : ` Confidence (advisory): ${confidence}.`;
}

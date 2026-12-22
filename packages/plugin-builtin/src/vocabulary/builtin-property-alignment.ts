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
  NEW_PROPERTY_CHOICE,
  type PropertyAlignmentV1,
  type PropertyRankingDecision,
  type PropertyValueDimension,
  type RankPropertiesInput,
  type RankPropertiesResult,
} from "@getkibi/plugin-sdk";
import { normalizeKey } from "../ontology/normalize.js";

/** Returns false only when both dimensions are known and unequal. */
export function propertyDimensionsCompatible(
  left: PropertyValueDimension | undefined,
  right: PropertyValueDimension | undefined,
): boolean {
  if (!left || !right || left === "unknown" || right === "unknown") {
    return true;
  }
  return left === right;
}

/**
 * Deterministic offline builtin for kibi.property-alignment.v1.
 * Reuses an existing property key only on exact normalized-key match with a
 * compatible physical dimension; otherwise returns `new_property`.
 */
export class BuiltinPropertyAlignment implements PropertyAlignmentV1 {
  readonly id = "kibi-plugin-builtin.property-alignment";

  rankProperties(input: RankPropertiesInput): RankPropertiesResult {
    const decisions: PropertyRankingDecision[] = input.clauses.map((clause) => {
      const target = normalizeKey(clause.proposedPropertyKey);
      if (target) {
        const match = clause.candidates.find(
          (candidate) =>
            normalizeKey(candidate.propertyKey) === target &&
            propertyDimensionsCompatible(
              clause.valueDimension,
              candidate.valueDimension,
            ),
        );
        if (match !== undefined) {
          return {
            claimKey: clause.claimKey,
            choice: match.propertyKey,
            confidence: 1,
          };
        }
      }
      return {
        claimKey: clause.claimKey,
        choice: NEW_PROPERTY_CHOICE,
        confidence: 1,
      };
    });
    return { decisions };
  }
}

export function createBuiltinPropertyAlignment(): BuiltinPropertyAlignment {
  return new BuiltinPropertyAlignment();
}

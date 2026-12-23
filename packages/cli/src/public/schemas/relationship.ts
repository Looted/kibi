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

import type { DomainRelationshipType } from "./domain-zod.js";
import { RELATIONSHIP_JSON_SCHEMA } from "./domain.generated.js";

export interface RelationshipJsonSchema {
  $id: string;
  title: string;
  type: "object";
  properties: {
    type: { type: "string"; enum: readonly DomainRelationshipType[] };
    from: { type: "string" };
    to: { type: "string" };
    created_at: { type: "string" };
    created_by: { type: "string" };
    source: { type: "string" };
    confidence: { type: "number"; minimum: number; maximum: number };
  };
  required: string[];
  additionalProperties: boolean;
}

// Derived from `relationshipZodSchema` at build time.
const relationshipSchema =
  RELATIONSHIP_JSON_SCHEMA as unknown as RelationshipJsonSchema;

export default relationshipSchema;

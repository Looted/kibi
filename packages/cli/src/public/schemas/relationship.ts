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

import { z } from "zod";
import {
  type DomainRelationshipType,
  RELATIONSHIP_TYPES,
  relationshipZodSchema,
} from "./domain-zod.js";

const { $schema: _unusedSchema, ...generated } = z.toJSONSchema(
  relationshipZodSchema,
) as Record<string, unknown>;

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

const relationshipSchema: RelationshipJsonSchema = {
  ...(generated as Omit<RelationshipJsonSchema, "$id" | "title">),
  $id: "relationship.schema.json",
  title: "Relationship",
  properties: {
    ...((generated["properties"] as RelationshipJsonSchema["properties"]) ?? {}),
    type: { type: "string", enum: RELATIONSHIP_TYPES },
  },
};

export default relationshipSchema;

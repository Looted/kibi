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

declare const BRAND: unique symbol;

export type Brand<T, Name extends string> = T & { readonly [BRAND]: Name };

export type EntityId = Brand<string, "EntityId">;
export type RequirementId = Brand<string, "RequirementId">;
export type ScenarioId = Brand<string, "ScenarioId">;
export type TestId = Brand<string, "TestId">;
export type AdrId = Brand<string, "AdrId">;
export type FactId = Brand<string, "FactId">;
export type SymbolId = Brand<string, "SymbolId">;
export type Sha256Hash = Brand<string, "Sha256Hash">;
export type WorkspaceRelPath = Brand<string, "WorkspaceRelPath">;
export type BranchName = Brand<string, "BranchName">;
export type IsoTimestamp = Brand<string, "IsoTimestamp">;

const ENTITY_ID_RE = /^[A-Za-z][A-Za-z0-9._-]*$/;
const SHA256_RE = /^(?:sha256:)?[0-9a-f]{64}$/;
const ISO_TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

export function isEntityId(value: string): value is EntityId {
  return ENTITY_ID_RE.test(value);
}

export function asEntityId(value: string): EntityId {
  if (!isEntityId(value)) {
    throw new TypeError(`Invalid EntityId: ${value}`);
  }
  return value;
}

export function isSha256Hash(value: string): value is Sha256Hash {
  return SHA256_RE.test(value);
}

export function asSha256Hash(value: string): Sha256Hash {
  if (!isSha256Hash(value)) {
    throw new TypeError(`Invalid Sha256Hash: ${value}`);
  }
  return value;
}

export function isWorkspaceRelPath(value: string): value is WorkspaceRelPath {
  if (value.length === 0) return false;
  if (value.startsWith("/") || value.startsWith("\\")) return false;
  if (/^[A-Za-z]:/.test(value)) return false;
  const segments = value.split(/[\\/]/);
  return !segments.some((segment) => segment === "..");
}

export function asWorkspaceRelPath(value: string): WorkspaceRelPath {
  if (!isWorkspaceRelPath(value)) {
    throw new TypeError(`Invalid WorkspaceRelPath: ${value}`);
  }
  return value;
}

export function isIsoTimestamp(value: string): value is IsoTimestamp {
  return ISO_TIMESTAMP_RE.test(value) && !Number.isNaN(Date.parse(value));
}

export function asIsoTimestamp(value: string): IsoTimestamp {
  if (!isIsoTimestamp(value)) {
    throw new TypeError(`Invalid IsoTimestamp: ${value}`);
  }
  return value;
}

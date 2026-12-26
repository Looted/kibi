/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// Schema 8 requires body context on current entities and pins requirement
// semantic_text so context sections never change a requirement's meaning.
// Schema 9 adds decision firmness on requirements and ADRs and requires a
// "Why this changed" section on new supersedes.
// Schema 10 reads a requirement or ADR without firmness as firm unless an
// agent wrote it.
// Schema 11 checks each current requirement's evidence level against its
// floor (required_evidence, else tested when firm).
// Schema 12 requires every certificate-kind proof contract to name the
// claims it proves.
// Schema 13 derives symbol coordinates on every sync and keeps
// .kb/symbol-coordinates.yaml out of Git.
// Schema 14 adds the retired requirement status (with retired_reason) and
// blocks current facts, scenarios and tests owned only by retired
// requirements.
// Schema 15 gives a requirement a person approved (origin.approved_by) the
// tested evidence floor unless it sets required_evidence or states its
// firmness.
// Schema 16 restores subject facts as domain definitions: a subject needs a
// definition and no duplicate, and every unmodeled claim names its subjects.
// Schema 17 requires a must requirement written after the upgrade to have a
// success scenario that assumes facts on its subjects.
// Schema 18 blocks every stored pair with an unmodeled rule claim until it is
// modeled or a checkable pair_reviews verdict settles it.
// Schema 19 blocks two value facts that state one quantity under different
// subject or property keys (quantity-duplicate); the upgrade lists the pairs.
// Schema 20 adds Kibi levels (kibi.level remember | test, test when unset):
// the upgrade leaves the level as it is and says how to choose remember.
// Schema 21 adds what a requirement rests on (rests_on), carried to the
// requirement that supersedes it; earlier releases would drop it.
// Schema 22 adds the inputs a test observed to its proof receipt
// (case_witnesses); earlier releases reject such a receipt and quarantine the
// test, so they ask for this release instead.
// Schema 23 checks that a set fact naming a code-read domain (domain_source)
// covers every member of it: the fact names each member and a passing test
// records a case witness for each (domain-member-uncovered).
// Schema 24 applies claim-subject-undefined to the subjects of the facts a
// current requirement grounds on, archived subject facts included.
// A bump updates SUPPORTED_KB_SCHEMA_VERSION in
// packages/agent-core/src/kb-schema.ts too: it is the newer-schema refusal's
// copy of this number, and a unit test pins the two together.
export const LATEST_KB_SCHEMA_VERSION = 24;

export interface SchemaVersionStatus {
  status: "missing" | "invalid" | "older" | "current" | "newer";
  currentVersion: number | null;
  latestVersion: number;
  needsMigration: boolean;
  warning: string | null;
}

export type SchemaVersionSource =
  | { schemaVersion: number | string | null | undefined }
  | null
  | undefined;

export function normalizeSchemaVersion(
  schemaVersion: number | string | null | undefined,
): number | null {
  if (schemaVersion === undefined || schemaVersion === null) {
    return null;
  }

  if (typeof schemaVersion === "number") {
    return Number.isInteger(schemaVersion) ? schemaVersion : null;
  }

  const trimmed = schemaVersion.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isInteger(parsed) ? parsed : null;
}

export function getSchemaVersionStatus(
  config?: SchemaVersionSource,
): SchemaVersionStatus {
  const latestVersion = LATEST_KB_SCHEMA_VERSION;
  // An explicit null counts as a recorded (invalid) version.
  const hasSchemaVersion = config?.schemaVersion !== undefined;
  const currentVersion = normalizeSchemaVersion(config?.schemaVersion);

  if (currentVersion === null) {
    return {
      status: hasSchemaVersion ? "invalid" : "missing",
      currentVersion: null,
      latestVersion,
      needsMigration: true,
      warning: hasSchemaVersion
        ? "KB schemaVersion is invalid; run 'kibi migrate' to plan the repair."
        : "KB schemaVersion is missing; the repository should be initialized or migrated.",
    };
  }

  if (currentVersion > latestVersion) {
    return {
      status: "newer",
      currentVersion,
      latestVersion,
      needsMigration: false,
      warning: `KB schemaVersion ${currentVersion} is newer than the latest supported version ${latestVersion}.`,
    };
  }

  if (currentVersion < latestVersion) {
    return {
      status: "older",
      currentVersion,
      latestVersion,
      needsMigration: true,
      warning: `KB schemaVersion ${currentVersion} is older than the latest version ${latestVersion}; run 'kibi migrate' to plan the upgrade.`,
    };
  }

  return {
    status: "current",
    currentVersion,
    latestVersion,
    needsMigration: false,
    warning: null,
  };
}

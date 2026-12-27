import { describe, expect, test } from "bun:test";
import {
  assumptionsNote,
  caseWitnessesNote,
  domainCoverageNote,
  groundedSubjectsNote,
} from "../../src/commands/migrate.js";
import {
  LATEST_KB_SCHEMA_VERSION,
  getSchemaVersionStatus,
  normalizeSchemaVersion,
} from "../../src/utils/schema-version.js";

const MISSING = {
  status: "missing",
  currentVersion: null,
  latestVersion: LATEST_KB_SCHEMA_VERSION,
  needsMigration: true,
  warning:
    "KB schemaVersion is missing; the repository should be initialized or migrated.",
};
const INVALID = {
  ...MISSING,
  status: "invalid",
  warning:
    "KB schemaVersion is invalid; run 'kibi migrate' to plan the repair.",
};

describe("schema version status", () => {
  test("the latest schema is 24", () => {
    expect(LATEST_KB_SCHEMA_VERSION).toBe(24);
  });

  test("the schema 21 upgrade writes nothing and says what rests_on is for", () => {
    expect(assumptionsNote(false)).toStartWith(
      "Schema 21: a requirement can record what it rests on (rests_on)",
    );
    expect(assumptionsNote(false)).toEndWith("Nothing is written.");
    expect(assumptionsNote(true)).toBe(`dry run: ${assumptionsNote(false)}`);
  });

  test("the schema 22 upgrade writes nothing and says what case_witnesses is for", () => {
    expect(caseWitnessesNote(false)).toStartWith(
      "Schema 22: a proof receipt can record the inputs its test observed (case_witnesses)",
    );
    expect(caseWitnessesNote(false)).toContain("quarantine its test");
    expect(caseWitnessesNote(false)).toEndWith("Nothing is written.");
    expect(caseWitnessesNote(true)).toBe(
      `dry run: ${caseWitnessesNote(false)}`,
    );
  });

  test("the schema 23 upgrade writes nothing and says what domain_source is for", () => {
    expect(domainCoverageNote(false)).toStartWith(
      "Schema 23: a set fact can name the code-read domain its members belong to (domain_source",
    );
    expect(domainCoverageNote(false)).toContain("domain-member-uncovered");
    expect(domainCoverageNote(false)).toEndWith("Nothing is written.");
    expect(domainCoverageNote(true)).toBe(
      `dry run: ${domainCoverageNote(false)}`,
    );
  });

  test("the schema 24 upgrade writes nothing and says what is now reported", () => {
    expect(groundedSubjectsNote(false)).toStartWith(
      "Schema 24: every fact a current requirement constrains or grounds on must be on a subject an active subject fact defines",
    );
    expect(groundedSubjectsNote(false)).toContain("claim-subject-undefined");
    expect(groundedSubjectsNote(false)).toEndWith("Nothing is written.");
    expect(groundedSubjectsNote(true)).toBe(
      `dry run: ${groundedSubjectsNote(false)}`,
    );
  });

  test("normalizes integers and integer strings only", () => {
    expect(normalizeSchemaVersion(undefined)).toBeNull();
    expect(normalizeSchemaVersion(null)).toBeNull();
    expect(normalizeSchemaVersion(3)).toBe(3);
    expect(normalizeSchemaVersion(3.5)).toBeNull();
    expect(normalizeSchemaVersion(" 4 ")).toBe(4);
    expect(normalizeSchemaVersion("  ")).toBeNull();
    expect(normalizeSchemaVersion("4.5")).toBeNull();
    expect(normalizeSchemaVersion("x")).toBeNull();
  });

  test("a missing version needs migration", () => {
    expect<unknown>(getSchemaVersionStatus()).toStrictEqual(MISSING);
    expect<unknown>(getSchemaVersionStatus(null)).toStrictEqual(MISSING);
    expect<unknown>(
      getSchemaVersionStatus({ schemaVersion: undefined }),
    ).toStrictEqual(MISSING);
  });

  test("a recorded but unusable version is invalid", () => {
    expect<unknown>(
      getSchemaVersionStatus({ schemaVersion: null }),
    ).toStrictEqual(INVALID);
    expect<unknown>(
      getSchemaVersionStatus({ schemaVersion: "x" }),
    ).toStrictEqual(INVALID);
  });

  test("older, current and newer versions", () => {
    const latest = LATEST_KB_SCHEMA_VERSION;
    expect(getSchemaVersionStatus({ schemaVersion: latest - 1 })).toStrictEqual(
      {
        status: "older",
        currentVersion: latest - 1,
        latestVersion: latest,
        needsMigration: true,
        warning: `KB schemaVersion ${latest - 1} is older than the latest version ${latest}; run 'kibi migrate' to plan the upgrade.`,
      },
    );
    expect(getSchemaVersionStatus({ schemaVersion: latest })).toStrictEqual({
      status: "current",
      currentVersion: latest,
      latestVersion: latest,
      needsMigration: false,
      warning: null,
    });
    expect(getSchemaVersionStatus({ schemaVersion: latest + 1 })).toStrictEqual(
      {
        status: "newer",
        currentVersion: latest + 1,
        latestVersion: latest,
        needsMigration: false,
        warning: `KB schemaVersion ${latest + 1} is newer than the latest supported version ${latest}.`,
      },
    );
  });
});

import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import { telemetryOutcome } from "../src/usage-telemetry";

// A refusal nobody added to the rejected categories is reported as a Kibi
// fault, so every code the sources raise has to be classified one way or the
// other.

const PACKAGES = path.resolve(import.meta.dir, "../..");

/** Codes that name a failure of Kibi or of what it runs on. */
const FAULT_CODES = [
  "BRANCH_RESOLUTION_FAILED",
  "COORDINATE_ARTIFACT_INVALID",
  "ENGINE_RUNTIME_MISMATCH",
  "ENGINE_SHUTDOWN_TIMEOUT",
  "ENGINE_SOCKET_UNREACHABLE",
  "ENGINE_STOP_TIMEOUT",
  "ENGINE_UNRESPONSIVE",
  "KB_SAVE_FAILED",
  // A plugin package that is installed broken.
  "MISSING_KIBI_PLUGIN_EXPORT",
  "MISSING_PACKAGE_VERSION",
  "OPERATION_FAILED",
  // Each process has one stdin reader; a second read is a Kibi fault.
  "STDIN_ALREADY_READ",
  "PARTIAL_COMMIT_REPAIR_REQUIRED",
  "PLAN_APPLY_RECOVERY_REQUIRED",
  "PLUGIN_VERSION_MISMATCH",
  "PROLOG_UNAVAILABLE",
  "PROTOCOL_VALIDATION_FAILED",
  "RECOVERY_BACKUP_EXISTS",
  "RECOVERY_TARGET_MISSING",
  "RELATIONSHIP_SHARD_CLEAR_FAILED",
  "RPC_FAILED",
  "RPC_UNAVAILABLE",
  "SNAPSHOT_COMPILE_REFUSED",
  "SOURCE_ANALYZER_UNAVAILABLE",
  "SOURCE_COMMIT_REPAIR_REQUIRED",
  "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
  "SOURCE_MUTATION_LOCK_RELEASE_FAILED",
  "SOURCE_MUTATION_LOCK_TIMEOUT",
  "SOURCE_MUTATION_POST_COMMIT_FAILED",
  "STAGING_ATTACH_FAILED",
  "STAGING_SAVE_FAILED",
  "SYMBOL_COMPILER_LOCK_RELEASE_FAILED",
  "SYMBOL_NOT_FOUND",
  "SYNC_CACHE_KEY_INVALID",
  "SYNC_CHECKPOINT_FAILED",
  "WORKSPACE_SNAPSHOT_UNAVAILABLE",
];

const RAISED =
  /\bnew\s+(?:InputError|OperationError|KbRejection|SyncError|PluginValidationError)\(\s*(?:"([A-Z][A-Z0-9_]+)"|([A-Z][A-Z0-9_]*_CODE)\b)/g;
const CONSTANT = /\b([A-Z][A-Z0-9_]*_CODE)\s*=\s*"([A-Z][A-Z0-9_]+)"/g;

function sources(directory: string): string[] {
  return fs
    .readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts"))
    .map((file) => fs.readFileSync(path.join(directory, file), "utf8"));
}

function declaredCodes(): string[] {
  const texts = ["agent-core", "cli", "mcp", "runtime"].flatMap((name) =>
    sources(path.join(PACKAGES, name, "src")),
  );
  const constants = new Map(
    texts.flatMap((text) =>
      [...text.matchAll(CONSTANT)].map(
        (match) => [match[1] as string, match[2] as string] as const,
      ),
    ),
  );
  const codes = texts.flatMap((text) =>
    [...text.matchAll(RAISED)].map(
      (match) => match[1] ?? constants.get(match[2] as string) ?? match[2],
    ),
  );
  // The union types list codes that only some call sites spell out.
  const unions = ["cli-errors.ts", "diagnostics.ts"].flatMap((file) => {
    const text = fs.readFileSync(path.join(PACKAGES, "cli/src", file), "utf8");
    const union = text.match(
      /export type (?:KbRejectionCode|BranchErrorCode) =([^;]+);/,
    )?.[1] as string;
    return [...union.matchAll(/"([A-Z0-9_]+)"/g)].map((match) => match[1]);
  });
  return [...new Set([...codes, ...unions] as string[])].sort();
}

describe("every raised code is classified", () => {
  // UNKNOWN_ERROR is the branch resolver's catch-all; sync reports it as
  // BRANCH_RESOLUTION_FAILED.
  const faults = new Set([...FAULT_CODES, "UNKNOWN_ERROR"]);
  const codes = declaredCodes();

  test("the sources are found", () => {
    expect(codes.length).toBeGreaterThan(60);
    expect(codes).toContain("CREDENTIAL_VALUE_IN_KNOWLEDGE");
  });

  test("a code is a rejection unless it is listed as a fault", () => {
    const unclassified = codes.filter(
      (code) =>
        !faults.has(code) &&
        telemetryOutcome("error", code.toLowerCase()) !== "rejected",
    );
    expect(unclassified).toEqual([]);
  });

  test("a listed fault stays an error and is still raised", () => {
    for (const code of FAULT_CODES) {
      expect(telemetryOutcome("error", code.toLowerCase())).toBe("error");
    }
  });
});

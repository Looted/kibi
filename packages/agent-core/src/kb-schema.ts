import fs from "node:fs";
import path from "node:path";

/**
 * Refusal of a knowledge base written by a newer Kibi.
 *
 * A Kibi that reads a KB whose `.kb/manifest.json` records a newer
 * `schemaVersion` (or a newer manifest format) silently misreads or drops the
 * records it does not know. Every CLI command, MCP tool and agent hook asks
 * this module first and refuses with the one message below.
 *
 * `SUPPORTED_KB_SCHEMA_VERSION` must equal the CLI's
 * `LATEST_KB_SCHEMA_VERSION` (packages/cli/src/utils/schema-version.ts); a
 * schema bump updates both, and a unit test pins them together.
 */

export const SUPPORTED_KB_SCHEMA_VERSION = 23;

/** Highest `.kb/manifest.json` `manifestVersion` this build understands. */
export const SUPPORTED_KB_MANIFEST_VERSION = 1;

/** Stable error code a refusal carries wherever a surface has error codes. */
export const KB_SCHEMA_NEWER_CODE = "KB_SCHEMA_NEWER";

export type NewerKbSchemaRefusal = {
  /** The schema the manifest records, or null when only its format is newer. */
  schemaVersion: number | null;
  /** The newest schema this build supports. */
  supported: number;
  /** The upgrade message every surface shows. */
  message: string;
};

const UPGRADE_ADVICE =
  "Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

export function newerKbSchemaMessage(
  schemaVersion: number | null,
  supported: number = SUPPORTED_KB_SCHEMA_VERSION,
): string {
  const used =
    schemaVersion === null
      ? "a newer Kibi manifest format"
      : `Kibi schema ${schemaVersion}`;
  return `This knowledge base uses ${used}, but this Kibi supports schema ${supported} at most. ${UPGRADE_ADVICE}`;
}

function readManifest(workspaceRoot: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(
      fs.readFileSync(path.join(workspaceRoot, ".kb", "manifest.json"), "utf8"),
    );
  } catch {
    // Missing, unreadable or not JSON: nothing says the KB is newer.
    return null;
  }
  return parsed !== null && typeof parsed === "object"
    ? (parsed as Record<string, unknown>)
    : null;
}

/** The schema the workspace's manifest records; 0 when it records none. */
export function kbSchemaVersion(workspaceRoot: string): number {
  const version = readManifest(workspaceRoot)?.schemaVersion;
  return typeof version === "number" ? version : 0;
}

/**
 * The refusal for a workspace whose KB was written by a newer Kibi, or null
 * when there is no manifest, it cannot be read, or it is not newer.
 */
export function newerKbSchemaRefusal(
  workspaceRoot: string,
  supported: number = SUPPORTED_KB_SCHEMA_VERSION,
): NewerKbSchemaRefusal | null {
  const manifest = readManifest(workspaceRoot);
  if (manifest === null) return null;
  const { schemaVersion, manifestVersion } = manifest;
  if (
    Number.isInteger(schemaVersion) &&
    (schemaVersion as number) > supported
  ) {
    return {
      schemaVersion: schemaVersion as number,
      supported,
      message: newerKbSchemaMessage(schemaVersion as number, supported),
    };
  }
  if (
    Number.isInteger(manifestVersion) &&
    (manifestVersion as number) > SUPPORTED_KB_MANIFEST_VERSION
  ) {
    return {
      schemaVersion: null,
      supported,
      message: newerKbSchemaMessage(null, supported),
    };
  }
  return null;
}

/** Which kind of hook event is running, as far as the refusal notice cares. */
export type KbSchemaHookEvent = "session-start" | "prompt" | "other";

export type KbSchemaHookGate =
  | { refused: false }
  | {
      refused: true;
      /** The upgrade message to hand the agent now, or null to stay silent. */
      notice: string | null;
    };

const NOTICE_MARKER = "kb-schema-newer.noted";

function markNoticed(stateDir: string): void {
  try {
    fs.mkdirSync(stateDir, { recursive: true });
    fs.writeFileSync(path.join(stateDir, NOTICE_MARKER), "");
  } catch {
    // Without a marker the notice may repeat; it never blocks the hook.
  }
}

/**
 * What an agent hook does in a workspace that is opted in. A hook that gets
 * `refused: true` builds nothing from the KB (no snippets, no guards): the
 * KB's records may be ones this build would misread. The session-start event
 * carries the upgrade message; the first prompt of a session that has state
 * (`stateDir`) carries it too when the start event did not; every other
 * event gets `notice: null`.
 */
export function kbSchemaHookGate(
  workspaceRoot: string,
  event: KbSchemaHookEvent,
  stateDir?: string,
  supported: number = SUPPORTED_KB_SCHEMA_VERSION,
): KbSchemaHookGate {
  const refusal = newerKbSchemaRefusal(workspaceRoot, supported);
  if (refusal === null) return { refused: false };
  if (event === "session-start") {
    if (stateDir !== undefined) markNoticed(stateDir);
    return { refused: true, notice: refusal.message };
  }
  if (event === "prompt" && stateDir !== undefined) {
    if (fs.existsSync(path.join(stateDir, NOTICE_MARKER))) {
      return { refused: true, notice: null };
    }
    markNoticed(stateDir);
    return { refused: true, notice: refusal.message };
  }
  return { refused: true, notice: null };
}

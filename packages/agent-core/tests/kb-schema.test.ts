import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  KB_SCHEMA_NEWER_CODE,
  SUPPORTED_KB_MANIFEST_VERSION,
  SUPPORTED_KB_SCHEMA_VERSION,
  kbSchemaHookGate,
  newerKbSchemaMessage,
  newerKbSchemaRefusal,
} from "../src/kb-schema";

const tempRoots: string[] = [];

function workspaceWithManifest(manifest: string | object | null): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-kb-schema-"));
  tempRoots.push(root);
  fs.mkdirSync(path.join(root, ".kb"), { recursive: true });
  if (manifest !== null) {
    fs.writeFileSync(
      path.join(root, ".kb", "manifest.json"),
      typeof manifest === "string" ? manifest : JSON.stringify(manifest),
    );
  }
  return root;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("supported schema constants", () => {
  test("match the CLI's latest KB schema and manifest versions", () => {
    const cliSchema = fs.readFileSync(
      path.join(import.meta.dir, "../../cli/src/utils/schema-version.ts"),
      "utf8",
    );
    const cliManifest = fs.readFileSync(
      path.join(import.meta.dir, "../../cli/src/utils/kb-manifest.ts"),
      "utf8",
    );
    expect(cliSchema).toContain(
      `export const LATEST_KB_SCHEMA_VERSION = ${SUPPORTED_KB_SCHEMA_VERSION};`,
    );
    expect(cliManifest).toContain(
      `export const KB_MANIFEST_VERSION = ${SUPPORTED_KB_MANIFEST_VERSION};`,
    );
  });
});

describe("newerKbSchemaRefusal", () => {
  test("refuses a schema newer than the supported one with the upgrade message", () => {
    const root = workspaceWithManifest({
      manifestVersion: 1,
      schemaVersion: SUPPORTED_KB_SCHEMA_VERSION + 1,
    });
    const refusal = newerKbSchemaRefusal(root);
    expect(refusal).toEqual({
      schemaVersion: SUPPORTED_KB_SCHEMA_VERSION + 1,
      supported: SUPPORTED_KB_SCHEMA_VERSION,
      message: `This knowledge base uses Kibi schema ${SUPPORTED_KB_SCHEMA_VERSION + 1}, but this Kibi supports schema ${SUPPORTED_KB_SCHEMA_VERSION} at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.`,
    });
  });

  test("uses the supported schema it is given", () => {
    const root = workspaceWithManifest({
      manifestVersion: 1,
      schemaVersion: 5,
    });
    expect(newerKbSchemaRefusal(root, 5)).toBeNull();
    expect(newerKbSchemaRefusal(root, 4)?.message).toContain(
      "supports schema 4 at most",
    );
  });

  test("accepts the current and an older schema", () => {
    for (const schemaVersion of [SUPPORTED_KB_SCHEMA_VERSION, 3]) {
      const root = workspaceWithManifest({ manifestVersion: 1, schemaVersion });
      expect(newerKbSchemaRefusal(root)).toBeNull();
    }
  });

  test("refuses a manifest format newer than this build reads", () => {
    const root = workspaceWithManifest({
      manifestVersion: SUPPORTED_KB_MANIFEST_VERSION + 1,
      schemaVersion: 3,
    });
    const refusal = newerKbSchemaRefusal(root);
    expect(refusal?.schemaVersion).toBeNull();
    expect(refusal?.message).toBe(newerKbSchemaMessage(null));
    expect(refusal?.message).toContain("a newer Kibi manifest format");
    expect(refusal?.message).toContain("Upgrade Kibi");
  });

  test("names the schema when both the schema and the format are newer", () => {
    const root = workspaceWithManifest({
      manifestVersion: 2,
      schemaVersion: SUPPORTED_KB_SCHEMA_VERSION + 4,
    });
    expect(newerKbSchemaRefusal(root)?.schemaVersion).toBe(
      SUPPORTED_KB_SCHEMA_VERSION + 4,
    );
  });

  test("does not refuse a missing, unparseable or non-object manifest", () => {
    expect(newerKbSchemaRefusal(workspaceWithManifest(null))).toBeNull();
    expect(newerKbSchemaRefusal(workspaceWithManifest("{not json"))).toBeNull();
    expect(newerKbSchemaRefusal(workspaceWithManifest("null"))).toBeNull();
    expect(newerKbSchemaRefusal(workspaceWithManifest("[30]"))).toBeNull();
    expect(newerKbSchemaRefusal(workspaceWithManifest("{}"))).toBeNull();
  });

  test("ignores a schemaVersion that is not an integer", () => {
    for (const schemaVersion of ["99", 99.5, null]) {
      const root = workspaceWithManifest({ manifestVersion: 1, schemaVersion });
      expect(newerKbSchemaRefusal(root)).toBeNull();
    }
    const noVersions = workspaceWithManifest({ manifestVersion: "9" });
    expect(newerKbSchemaRefusal(noVersions)).toBeNull();
  });

  test("exposes a stable error code", () => {
    expect(KB_SCHEMA_NEWER_CODE).toBe("KB_SCHEMA_NEWER");
  });
});

describe("kbSchemaHookGate", () => {
  const newer = {
    manifestVersion: 1,
    schemaVersion: SUPPORTED_KB_SCHEMA_VERSION + 1,
  };
  const message = newerKbSchemaMessage(SUPPORTED_KB_SCHEMA_VERSION + 1);

  test("lets a current or missing KB through untouched", () => {
    const root = workspaceWithManifest({
      manifestVersion: 1,
      schemaVersion: SUPPORTED_KB_SCHEMA_VERSION,
    });
    const stateDir = path.join(root, "state");
    expect(kbSchemaHookGate(root, "session-start", stateDir)).toEqual({
      refused: false,
    });
    expect(kbSchemaHookGate(workspaceWithManifest(null), "prompt")).toEqual({
      refused: false,
    });
    expect(fs.existsSync(stateDir)).toBe(false);
  });

  test("session start carries the message and notes it in the session state", () => {
    const root = workspaceWithManifest(newer);
    const stateDir = path.join(root, "state", "session");
    expect(kbSchemaHookGate(root, "session-start", stateDir)).toEqual({
      refused: true,
      notice: message,
    });
    // The start event already said it: the first prompt stays quiet.
    expect(kbSchemaHookGate(root, "prompt", stateDir)).toEqual({
      refused: true,
      notice: null,
    });
  });

  test("session start without session state still carries the message", () => {
    const root = workspaceWithManifest(newer);
    expect(kbSchemaHookGate(root, "session-start")).toEqual({
      refused: true,
      notice: message,
    });
    expect(kbSchemaHookGate(root, "prompt")).toEqual({
      refused: true,
      notice: null,
    });
  });

  test("the first prompt carries it once when no start event did", () => {
    const root = workspaceWithManifest(newer);
    const stateDir = path.join(root, "state");
    expect(kbSchemaHookGate(root, "prompt", stateDir).refused).toBe(true);
    expect(kbSchemaHookGate(root, "prompt", stateDir)).toEqual({
      refused: true,
      notice: null,
    });
  });

  test("every other event stays silent", () => {
    const root = workspaceWithManifest(newer);
    const stateDir = path.join(root, "state");
    expect(kbSchemaHookGate(root, "other", stateDir)).toEqual({
      refused: true,
      notice: null,
    });
    expect(fs.existsSync(stateDir)).toBe(false);
  });

  test("a state directory that cannot be written does not stop the notice", () => {
    const root = workspaceWithManifest(newer);
    const blocker = path.join(root, "blocker");
    fs.writeFileSync(blocker, "");
    expect(
      kbSchemaHookGate(root, "session-start", path.join(blocker, "state")),
    ).toEqual({ refused: true, notice: message });
  });
});

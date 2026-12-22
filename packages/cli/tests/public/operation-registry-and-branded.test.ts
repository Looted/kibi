import { describe, expect, test } from "bun:test";
import {
  OPERATION_CATALOG,
  type OperationRegistry,
  getSpec,
  listSpecs,
} from "../../src/public/operations/catalog.js";
import {
  asEntityId,
  asIsoTimestamp,
  asSha256Hash,
  asWorkspaceRelPath,
  isEntityId,
  isIsoTimestamp,
  isSha256Hash,
  isWorkspaceRelPath,
} from "../../src/public/types/branded.js";

describe("mapped OperationRegistry", () => {
  test("getSpec and getTypedSpec return the exact resolved spec for every catalog entry", () => {
    const specs = listSpecs();
    expect(specs.length).toBe(OPERATION_CATALOG.length);
    for (const spec of specs) {
      const resolved = getSpec(spec.name);
      expect(resolved).toBe(spec);
      expect(resolved.resultVersion).toBeTruthy();
      expect(resolved.outputSchema).toBeTruthy();
    }
    const statusSpec: OperationRegistry["kb_status"] = getSpec("kb_status");
    expect(statusSpec.cliName).toBe("status");
  });
});

describe("branded domain primitives", () => {
  test("validates and brands EntityId, Sha256Hash, WorkspaceRelPath, and IsoTimestamp", () => {
    expect<string>(asEntityId("REQ-cli-gc")).toBe("REQ-cli-gc");
    expect(isEntityId("123-bad")).toBe(false);
    expect(() => asEntityId("bad id")).toThrow(TypeError);

    const hash = "a".repeat(64);
    expect<string>(asSha256Hash(hash)).toBe(hash);
    expect<string>(asSha256Hash(`sha256:${hash}`)).toBe(`sha256:${hash}`);
    expect(isSha256Hash("not-a-hash")).toBe(false);
    expect(() => asSha256Hash("short")).toThrow(TypeError);

    expect<string>(asWorkspaceRelPath("packages/cli/src/cli.ts")).toBe(
      "packages/cli/src/cli.ts",
    );
    expect(isWorkspaceRelPath("")).toBe(false);
    expect(isWorkspaceRelPath("/abs/path")).toBe(false);
    expect(isWorkspaceRelPath("\\win\\path")).toBe(false);
    expect(isWorkspaceRelPath("C:\\win\\path")).toBe(false);
    expect(isWorkspaceRelPath("../escape")).toBe(false);
    expect(isWorkspaceRelPath("a/../b")).toBe(false);
    expect(() => asWorkspaceRelPath("../escape")).toThrow(TypeError);

    expect<string>(asIsoTimestamp("2026-12-22T01:00:00Z")).toBe(
      "2026-12-22T01:00:00Z",
    );
    expect(isIsoTimestamp("2026-12-22")).toBe(false);
    expect(isIsoTimestamp("2026-99-99T00:00:00Z")).toBe(false);
    expect(() => asIsoTimestamp("not-a-date")).toThrow(TypeError);
  });
});

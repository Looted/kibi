import { describe, expect, test } from "bun:test";
import {
  OPERATION_CATALOG,
  type OperationRegistry,
  getSpec,
  listSpecs,
} from "../../src/public/operations/catalog.js";

describe("mapped OperationRegistry", () => {
  test("getSpec returns the exact resolved spec for every catalog entry", () => {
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

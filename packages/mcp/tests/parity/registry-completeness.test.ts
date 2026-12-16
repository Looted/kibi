import { describe, expect, test } from "bun:test";

import {
  CLI_ONLY_OPERATIONS,
  PARITY_CASES,
} from "../../../cli/tests/parity/cases.js";

describe("parity registry completeness", () => {
  test("contains exactly one completed parity case for every catalog operation", async () => {
    const { listSpecs } = await import("@getkibi/cli/operations");
    const specs = listSpecs();
    const counts = new Map<string, number>();
    for (const parityCase of PARITY_CASES) {
      counts.set(
        parityCase.operation,
        (counts.get(parityCase.operation) ?? 0) + 1,
      );
    }

    expect(specs).toHaveLength(28);
    // The operations the CLI runs and the MCP server does not list are named
    // here, so a new one cannot skip its parity case unnoticed.
    expect([...CLI_ONLY_OPERATIONS]).toEqual(["kb_supersede"]);
    const mcpSpecs = specs.filter(({ name }) => !CLI_ONLY_OPERATIONS.has(name));
    expect(PARITY_CASES).toHaveLength(27);
    for (const spec of mcpSpecs) {
      expect(
        counts.get(spec.name),
        `missing or duplicate parity case: ${spec.name}`,
      ).toBe(1);
    }
    expect([...counts.keys()].sort()).toEqual(
      mcpSpecs.map(({ name }) => name).sort(),
    );
  });
});

import { describe, expect, test } from "bun:test";
import { OPERATION_REGISTRY } from "@getkibi/agent-core/operation-registry";
import { listSpecs } from "../src/public/operations/catalog";

describe("the hook registry agent-core reads", () => {
  test("lists every catalog operation with its CLI route and effect on the KB, in catalog order", () => {
    expect(OPERATION_REGISTRY).toEqual(
      listSpecs().map((spec) => ({
        name: spec.name,
        cliName: spec.cliName,
        kbEffect: spec.kbEffect,
      })),
    );
  });

  test("an operation that mutates the KB or the workspace is not classed as a read", () => {
    for (const spec of listSpecs()) {
      const mutates = spec.effects.some(
        (effect) => effect === "kb-write" || effect === "workspace-write",
      );
      expect(`${spec.name}:${spec.kbEffect !== "read"}`).toBe(
        `${spec.name}:${mutates}`,
      );
    }
  });

  test("the operations that can write a requirement are the ones that take a requirement's statement or a plan", () => {
    expect(
      listSpecs()
        .filter((spec) => spec.kbEffect === "writes-requirement")
        .map((spec) => spec.name),
    ).toEqual(["kb_upsert", "kb_record", "kb_supersede", "kb_apply_plan"]);
  });
});

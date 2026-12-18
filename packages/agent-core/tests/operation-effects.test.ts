import { describe, expect, test } from "bun:test";

import { SHELL_TOOL_NAMES } from "../src/bash-command";
import { isRequirementUpsert } from "../src/decision-guard";
import {
  KB_WRITING_OPERATIONS,
  REQUIREMENT_WRITING_CLI_ROUTES,
  REQUIREMENT_WRITING_OPERATIONS,
  hostKbEffect,
  isKbWriteOperation,
  isRequirementWritingOperation,
  kbCallEffect,
  kbEffectOf,
  kibiCliEffect,
} from "../src/kb-mcp-tools";
import { OPERATION_REGISTRY } from "../src/operation-registry.generated";

const HASH = "a".repeat(64);

describe("operation effects read from the catalog registry", () => {
  test("the requirement-writing operations are the ones that can write a requirement", () => {
    expect([...REQUIREMENT_WRITING_OPERATIONS].sort()).toEqual([
      "kb_apply_plan",
      "kb_record",
      "kb_supersede",
      "kb_upsert",
    ]);
    expect([...REQUIREMENT_WRITING_CLI_ROUTES].sort()).toEqual([
      "apply-plan",
      "record",
      "supersede",
      "upsert",
    ]);
  });

  test("every requirement-writing operation is also a KB write", () => {
    for (const operation of REQUIREMENT_WRITING_OPERATIONS) {
      expect(KB_WRITING_OPERATIONS).toContain(operation);
      expect(isKbWriteOperation(operation)).toBe(true);
      expect(isRequirementWritingOperation(operation)).toBe(true);
    }
    expect(KB_WRITING_OPERATIONS).toContain("kb_delete");
    expect(isKbWriteOperation("kb_delete")).toBe(true);
    expect(isRequirementWritingOperation("kb_delete")).toBe(false);
  });

  test("reads and unknown names write nothing", () => {
    for (const operation of ["kb_check", "kb_search", "kb_validate_upsert"]) {
      expect(kbEffectOf(operation)).toBe("read");
      expect(isKbWriteOperation(operation)).toBe(false);
    }
    expect(kbEffectOf("kb_sync")).toBeUndefined();
    expect(kbEffectOf(undefined)).toBeUndefined();
    expect(isKbWriteOperation(undefined)).toBe(false);
    expect(isRequirementWritingOperation("kb_nope")).toBe(false);
  });

  test("the registry lists every operation once with a CLI route", () => {
    const names = OPERATION_REGISTRY.map((entry) => entry.name);
    expect(new Set(names).size).toBe(names.length);
    for (const entry of OPERATION_REGISTRY) {
      expect(entry.cliName.length).toBeGreaterThan(0);
    }
  });

  test("a call's effect drops for a dry run and for a plan-only supersede", () => {
    expect(kbCallEffect("kb_upsert", {})).toBe("writes-requirement");
    expect(kbCallEffect("kb_upsert", { dryRun: true })).toBe("read");
    expect(kbCallEffect("kb_delete", {})).toBe("writes-kb");
    expect(kbCallEffect("kb_delete", { dryRun: true })).toBe("read");
    expect(kbCallEffect("kb_supersede", {})).toBe("read");
    expect(kbCallEffect("kb_supersede", { approvedPlanHash: HASH })).toBe(
      "writes-requirement",
    );
    expect(kbCallEffect("kb_check", {})).toBe("read");
    expect(kbCallEffect(undefined, {})).toBe("read");
  });

  test("a CLI command's effect follows its route, dry runs and plans", () => {
    expect(kibiCliEffect("npx --no-install kibi record --input -")).toBe(
      "writes-requirement",
    );
    expect(kibiCliEffect("kibi apply-plan --input -")).toBe(
      "writes-requirement",
    );
    expect(kibiCliEffect("kibi delete --input -")).toBe("writes-kb");
    expect(kibiCliEffect("kibi upsert --dry-run")).toBe("read");
    expect(kibiCliEffect(`kibi upsert '{"dryRun": true}'`)).toBe("read");
    expect(kibiCliEffect(`kibi supersede '{"from":"a","to":"b"}'`)).toBe(
      "read",
    );
    expect(
      kibiCliEffect(`kibi supersede '{"approvedPlanHash":"${HASH}"}'`),
    ).toBe("writes-requirement");
    expect(kibiCliEffect("kibi supersede --input -")).toBe(
      "writes-requirement",
    );
    expect(kibiCliEffect("kibi search x")).toBe("read");
    expect(kibiCliEffect("kibi sync")).toBe("read");
    expect(kibiCliEffect("echo hi")).toBe("read");
    expect(kibiCliEffect(undefined)).toBe("read");
  });

  test("a host call's effect is read through MCP names of every host and every shell tool", () => {
    for (const tool of [
      "mcp__kibi__kb_supersede",
      "kibi_kb_supersede",
      "MCP:kb_supersede",
      "mcp_kibi.kb_supersede",
    ]) {
      expect(hostKbEffect(tool, { approvedPlanHash: HASH })).toBe(
        "writes-requirement",
      );
      expect(hostKbEffect(tool, {})).toBe("read");
    }
    for (const shell of SHELL_TOOL_NAMES) {
      expect(
        hostKbEffect(shell, { command: "npx --no-install kibi record" }),
      ).toBe("writes-requirement");
      expect(hostKbEffect(shell, { command: "kibi status" })).toBe("read");
    }
    expect(
      hostKbEffect("exec_command", {
        command: ["bash", "-lc", "kibi record --input -"],
      }),
    ).toBe("writes-requirement");
    expect(hostKbEffect("Edit", { command: "kibi record" })).toBe("read");
    expect(hostKbEffect(undefined, undefined)).toBe("read");
  });

  test("a requirement written through the CLI is told from the other writes", () => {
    expect(isRequirementUpsert({ command: "kibi record --input -" })).toBe(
      true,
    );
    expect(isRequirementUpsert({ command: "kibi supersede --input -" })).toBe(
      true,
    );
    expect(
      isRequirementUpsert({ command: `kibi upsert '{"type":"req"}'` }),
    ).toBe(true);
    expect(
      isRequirementUpsert({ command: `kibi upsert '{"type":"fact"}'` }),
    ).toBe(false);
    expect(isRequirementUpsert({ command: "kibi apply-plan --input -" })).toBe(
      false,
    );
    expect(isRequirementUpsert({ command: "kibi delete --input -" })).toBe(
      false,
    );
  });
});

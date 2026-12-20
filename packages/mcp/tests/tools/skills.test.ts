import { describe, expect, test } from "bun:test";
import { KbRejection } from "@getkibi/runtime";
import {
  handleKbSkillsList,
  handleKbSkillsLoad,
  handleKbSkillsRead,
} from "../../src/tools/skills.js";

describe("MCP skills tool handlers", () => {
  test("lists bundled skills with the real kibi-usage bundle", async () => {
    const result = await handleKbSkillsList({});

    expect(result.structuredContent?.skills).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "kibi-usage",
          name: "Kibi Usage",
          resources: expect.arrayContaining(["resources/workflows.md"]),
        }),
      ]),
    );
    expect(result.content[0]?.text).toContain("kibi-usage");
  });

  test("loads bundled skill metadata, body, resources, content hash, and source type", async () => {
    const result = await handleKbSkillsLoad({ id: "kibi-usage" });

    expect(result.structuredContent?.metadata.id).toBe("kibi-usage");
    expect(result.structuredContent?.body).toContain("# Kibi Usage");
    expect(result.structuredContent?.resources).toEqual(
      expect.arrayContaining(["resources/relationship-directions.md"]),
    );
    expect(result.structuredContent?.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.structuredContent?.sourceType).toBe("bundled");
    expect(result.content[0]?.text).toContain(
      "Loaded bundled skill kibi-usage",
    );
    expect(result.content[0]?.text).toContain(
      "resources/relationship-directions.md",
    );
    expect(result.content[0]?.text).toContain("resources/fact-lanes.md");
    expect(result.content[0]?.text).toContain("resources/workflows.md");
  });

  test("reads declared bundled skill resources", async () => {
    const result = await handleKbSkillsRead({
      id: "kibi-usage",
      resource: "resources/workflows.md",
    });

    expect(result.structuredContent?.content).toContain("# Workflows");
    expect(result.content[0]?.text).toContain("Read bundled skill resource");
  });

  test("wraps invalid skill id errors", async () => {
    await expect(handleKbSkillsLoad({ id: "missing-skill" })).rejects.toThrow(
      "Skills load failed: Skill not found: missing-skill",
    );
  });

  test("a failure with no resource hint carries only the prefix and the cause's message", async () => {
    const load = await handleKbSkillsLoad({ id: "missing-skill" }).catch(
      (error: unknown) => error,
    );
    expect((load as Error).message).toBe(
      "Skills load failed: Skill not found: missing-skill",
    );
    const read = await handleKbSkillsRead({
      id: "   ",
      resource: "resources/workflows.md",
    }).catch((error: unknown) => error);
    expect((read as Error).message).toBe(
      "Skills read failed: id must be a non-empty string",
    );
  });

  test("wraps skill read errors without resource hints when id is blank", async () => {
    await expect(
      handleKbSkillsRead({ id: "   ", resource: "resources/workflows.md" }),
    ).rejects.toThrow("Skills read failed: id must be a non-empty string");
  });

  test("an unknown skill or resource is a typed, non-fault rejection", async () => {
    const caught = async (call: Promise<unknown>): Promise<unknown> => {
      try {
        await call;
      } catch (error) {
        return error;
      }
      throw new Error("expected a refusal");
    };
    const unknownSkill = await caught(handleKbSkillsLoad({ id: "missing" }));
    expect(unknownSkill).toBeInstanceOf(KbRejection);
    expect((unknownSkill as KbRejection).code).toBe("SKILL_NOT_FOUND");
    const unknownRead = await caught(
      handleKbSkillsRead({ id: "missing", resource: "resources/a.md" }),
    );
    expect((unknownRead as KbRejection).code).toBe("SKILL_NOT_FOUND");
    const unknownResource = await caught(
      handleKbSkillsRead({
        id: "kibi-usage",
        resource: "resources/missing.md",
      }),
    );
    expect(unknownResource).toBeInstanceOf(KbRejection);
    expect((unknownResource as KbRejection).code).toBe(
      "SKILL_RESOURCE_NOT_FOUND",
    );
    expect((unknownResource as Error).message).toContain(
      "Declared resources: ",
    );
    const escaping = await caught(
      handleKbSkillsRead({ id: "kibi-usage", resource: "../secrets.md" }),
    );
    expect((escaping as KbRejection).code).toBe("VALIDATION_FAILED");
  });

  test("a failure that is not a refusal keeps its cause", async () => {
    const blank = (await handleKbSkillsRead({
      id: "   ",
      resource: "resources/workflows.md",
    }).catch((error: unknown) => error)) as Error;
    expect(blank).not.toBeInstanceOf(KbRejection);
    expect(blank.cause).toBeInstanceOf(Error);
    expect((blank.cause as Error).message).toBe(
      "id must be a non-empty string",
    );
  });

  test("wraps invalid skill resource errors", async () => {
    await expect(
      handleKbSkillsRead({
        id: "kibi-usage",
        resource: "resources/missing.md",
      }),
    ).rejects.toThrow(
      /Skills read failed: Skill resource not found: kibi-usage\/resources\/missing.md[\s\S]*Declared resources: resources\/interfaces.md, resources\/hook-snippets.md, resources\/recording.md, [\s\S]*resources\/operation-access.md/,
    );
  });

  test("wraps empty id error for load", async () => {
    await expect(handleKbSkillsLoad({ id: "" })).rejects.toThrow(
      "Skills load failed: id must be a non-empty string",
    );
  });

  test("wraps empty id error for read", async () => {
    await expect(
      handleKbSkillsRead({ id: "", resource: "resources/workflows.md" }),
    ).rejects.toThrow("Skills read failed: id must be a non-empty string");
  });

  test("wraps empty resource error for read", async () => {
    await expect(
      handleKbSkillsRead({ id: "kibi-usage", resource: "" }),
    ).rejects.toThrow(
      "Skills read failed: resource must be a non-empty string",
    );
  });
});

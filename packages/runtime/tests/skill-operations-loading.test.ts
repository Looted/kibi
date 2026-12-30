// Behavioral contracts for the runtime skill subsystem and skill operations.
// Each assertion pins observable output, error contracts, or boundary
// semantics; the mutation suite (bun run test:mutation) fails if any of these
// contracts can be broken without a test noticing.
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import * as fs from "node:fs";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { OperationContext } from "@getkibi/cli/operations/runtime-types";

import {
  skillsListSpec,
  skillsLoadSpec,
  skillsReadSpec,
} from "../src/skill-operations.js";
import { resetBundledSkillsDir, setBundledSkillsDir } from "../src/skills.js";

function testContext(): OperationContext {
  return {
    workspaceRoot: process.cwd(),
    signal: new AbortController().signal,
    clock: () => new Date(),
  };
}

let fixtureRoot: string;
let outsideRoot: string;

beforeEach(() => {
  fixtureRoot = mkdtempSync(join(tmpdir(), "kibi-runtime-contracts-"));
  outsideRoot = mkdtempSync(join(tmpdir(), "kibi-runtime-contracts-out-"));
  setBundledSkillsDir(fixtureRoot);
});

afterEach(() => {
  rmSync(fixtureRoot, { recursive: true, force: true });
  rmSync(outsideRoot, { recursive: true, force: true });
});

afterAll(() => {
  resetBundledSkillsDir();
});

function writeSkill(
  id: string,
  frontmatter: Record<string, unknown>,
  body = "Skill body",
): string {
  const rootDir = join(fixtureRoot, id);
  mkdirSync(rootDir, { recursive: true });
  const yaml = Object.entries(frontmatter)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join("\n");
  writeFileSync(join(rootDir, "SKILL.md"), `---\n${yaml}\n---\n${body}\n`);
  return rootDir;
}

function validFrontmatter(overrides: Record<string, unknown> = {}) {
  return {
    id: "valid-skill",
    name: "Valid Skill",
    description: "Loads a valid skill bundle",
    version: "1.0.0",
    kibiCompatibility: ">=0.11.0",
    tags: ["test"],
    resources: ["resources/example.txt"],
    ...overrides,
  };
}

describe("bundled skill operations", () => {
  test("list announces ids joined with commas and a text content type", async () => {
    writeSkill("zeta", validFrontmatter({ id: "zeta" }));
    writeSkill("alpha", validFrontmatter({ id: "alpha" }));
    const result = await skillsListSpec.execute({}, testContext());
    expect(result.content[0]?.type).toBe("text");
    expect(result.content[0]?.text).toBe("Found 2 bundled skills: alpha, zeta");
  });

  test("load rejects non-string ids with the field contract", async () => {
    await expect(
      skillsLoadSpec.execute({ id: 42 }, testContext()),
    ).rejects.toThrow("id must be a non-empty string");
  });

  test("load joins a two-resource roster with commas", async () => {
    const { tags: _tags, ...noOptional } = validFrontmatter({
      id: "two-resources",
      resources: ["resources/first.txt", "resources/second.txt"],
    });
    const rootDir = writeSkill("two-resources", noOptional);
    mkdirSync(join(rootDir, "resources"), { recursive: true });
    writeFileSync(join(rootDir, "resources/first.txt"), "first");
    writeFileSync(join(rootDir, "resources/second.txt"), "second");

    const result = await skillsLoadSpec.execute(
      { id: "two-resources" },
      testContext(),
    );
    expect(result.content[0]?.text).toBe(
      "Loaded bundled skill two-resources with 2 resources: resources/first.txt, resources/second.txt",
    );
  });

  test("skillsLoad hashes the body as UTF-8 text", async () => {
    const {
      tags: _tags,
      resources: _resources,
      ...noOptional
    } = validFrontmatter({
      id: "hashed",
    });
    writeSkill("hashed", noOptional);
    const crypto = await import("node:crypto");
    const updates: Array<string | Buffer>[] = [];
    const realCreateHash = crypto.createHash;
    const createSpy = spyOn(crypto, "createHash").mockImplementation(((
      algorithm: string,
    ) => {
      const hash = realCreateHash(algorithm);
      const originalUpdate = hash.update.bind(hash);
      hash.update = ((data: string | Buffer, encoding?: BufferEncoding) => {
        updates.push([data, encoding as BufferEncoding]);
        return typeof data === "string" && encoding !== undefined
          ? originalUpdate(data, encoding)
          : originalUpdate(data);
      }) as typeof hash.update;
      return hash;
    }) as typeof crypto.createHash);
    try {
      await skillsLoadSpec.execute({ id: "hashed" }, testContext());
    } finally {
      createSpy.mockRestore();
    }
    expect(updates.length).toBeGreaterThan(0);
    for (const [data, encoding] of updates) {
      expect(encoding).toBe("utf8");
      expect(typeof data).toBe("string");
    }
  });

  test("load announces an empty resource roster as none", async () => {
    const {
      tags: _tags,
      resources: _resources,
      ...noOptional
    } = validFrontmatter({
      id: "bare",
    });
    writeSkill("bare", noOptional);
    const result = await skillsLoadSpec.execute({ id: "bare" }, testContext());
    expect(result.content[0]?.type).toBe("text");
    expect(result.content[0]?.text).toBe(
      "Loaded bundled skill bare with 0 resources: none",
    );
    expect(result.structuredContent?.resources).toEqual([]);
  });

  test("load reads Kibi fields a skill keeps under metadata", async () => {
    mkdirSync(join(fixtureRoot, "nested"), { recursive: true });
    writeFileSync(
      join(fixtureRoot, "nested", "SKILL.md"),
      "---\nname: Nested\ndescription: Nested fields\nmetadata:\n  id: nested\n  version: 1.0.0\n  kibiCompatibility: '*'\n---\nBody\n",
    );
    const result = await skillsLoadSpec.execute(
      { id: "nested" },
      testContext(),
    );
    expect(result.content[0]?.text).toBe(
      "Loaded bundled skill nested with 0 resources: none",
    );
  });

  test("load announces multiple resources joined with commas", async () => {
    writeSkill("alpha", validFrontmatter({ id: "alpha" }));
    const result = await skillsLoadSpec.execute({ id: "alpha" }, testContext());
    expect(result.content[0]?.type).toBe("text");
    expect(result.content[0]?.text).toBe(
      "Loaded bundled skill alpha with 1 resources: resources/example.txt",
    );
  });

  test("read enforces non-empty string fields and a text content type", async () => {
    writeSkill("valid-skill", validFrontmatter());
    mkdirSync(join(fixtureRoot, "valid-skill", "resources"), {
      recursive: true,
    });
    writeFileSync(
      join(fixtureRoot, "valid-skill", "resources/example.txt"),
      "declared",
    );

    await expect(
      skillsReadSpec.execute(
        { id: 42, resource: "resources/example.txt" },
        testContext(),
      ),
    ).rejects.toThrow("id must be a non-empty string");
    await expect(
      skillsReadSpec.execute(
        { id: "", resource: "resources/example.txt" },
        testContext(),
      ),
    ).rejects.toThrow("id must be a non-empty string");
    await expect(
      skillsReadSpec.execute(
        { id: "valid-skill", resource: 42 },
        testContext(),
      ),
    ).rejects.toThrow("resource must be a non-empty string");
    await expect(
      skillsReadSpec.execute(
        { id: "valid-skill", resource: "  " },
        testContext(),
      ),
    ).rejects.toThrow("resource must be a non-empty string");

    const result = await skillsReadSpec.execute(
      { id: "valid-skill", resource: "resources/example.txt" },
      testContext(),
    );
    expect(result.content[0]?.type).toBe("text");
    expect(result.content[0]?.text).toBe(
      "Read bundled skill resource valid-skill/resources/example.txt",
    );
  });
});

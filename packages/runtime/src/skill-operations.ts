import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { OperationResult, OperationSpec } from "@getkibi/cli/operations";
import type { OperationContext } from "@getkibi/cli/operations/runtime-types";
import type { SkillManifest } from "./skill-system/types.js";
import {
  listBundledSkills,
  loadBundledSkill,
  readBundledSkillResource,
} from "./skills.js";

const REMEMBER_UNOFFERED_SKILLS: ReadonlySet<string> = new Set([
  "kibi-provable-code",
]);

/**
 * Whether the JSON file at `file` names the remember level through `level`.
 * A file that is unreadable, is not JSON, or has a shape `level` cannot read
 * (which throws) is not remember.
 */
function namesRememberLevel(
  file: string,
  level: (document: unknown) => unknown,
): boolean {
  try {
    // rationale: the answer only reaches offeredSkills, which negates it, so
    // the undefined an emptied catch block returns behaves exactly like false.
    // Stryker disable BlockStatement
    return (
      level(JSON.parse(readFileSync(file).toString("utf8"))) === "remember"
    );
  } catch {
    // Stryker restore BlockStatement
    return false;
  }
}

function isRememberLevel(workspaceRoot: string): boolean {
  const pkgPath = path.join(workspaceRoot, "package.json");
  // A package.json settles the level, even one that cannot be read.
  if (existsSync(pkgPath))
    return namesRememberLevel(
      pkgPath,
      (document) => (document as { kibi: { level?: unknown } }).kibi.level,
    );
  return namesRememberLevel(
    path.join(workspaceRoot, ".kb", "setup.json"),
    (document) => (document as { level?: unknown }).level,
  );
}

function offeredSkills(
  skills: readonly SkillManifest[],
  workspaceRoot: string,
): SkillManifest[] {
  const remember = isRememberLevel(workspaceRoot);
  return skills.filter(
    (skill) => !remember || !REMEMBER_UNOFFERED_SKILLS.has(skill.id),
  );
}

function assertNonEmptyString(value: string, field: string): void {
  if (value.trim() === "") {
    throw new Error(`${field} must be a non-empty string`);
  }
}

async function executeSkillsList(
  _input: Readonly<Record<string, unknown>>,
  context: OperationContext,
): Promise<OperationResult<{ readonly skills: readonly SkillManifest[] }>> {
  const skills = offeredSkills(listBundledSkills(), context.workspaceRoot);
  const ids = skills.map((skill) => skill.id).join(", ") || "none";
  return {
    content: [
      { type: "text", text: `Found ${skills.length} bundled skills: ${ids}` },
    ],
    structuredContent: { skills },
  };
}

async function executeSkillsLoad(
  input: Readonly<Record<string, unknown>>,
  _context: OperationContext,
): Promise<
  OperationResult<{
    readonly metadata: SkillManifest;
    readonly body: string;
    readonly resources: readonly string[];
    readonly contentHash: string;
    readonly sourceType: "bundled";
  }>
> {
  const rawId = input["id"];
  const id = typeof rawId === "string" ? rawId : "";
  assertNonEmptyString(id, "id");
  const bundle = loadBundledSkill(id);
  const resources = bundle.manifest.resources ?? [];
  const contentHash = createHash("sha256")
    .update(bundle.body, "utf8")
    .digest("hex");
  const resourceList = resources.length === 0 ? "none" : resources.join(", ");
  return {
    content: [
      {
        type: "text",
        text: `Loaded bundled skill ${bundle.manifest.id} with ${resources.length} resources: ${resourceList}`,
      },
    ],
    structuredContent: {
      metadata: bundle.manifest,
      body: bundle.body,
      resources,
      contentHash,
      sourceType: "bundled",
    },
  };
}

async function executeSkillsRead(
  input: Readonly<Record<string, unknown>>,
  _context: OperationContext,
): Promise<OperationResult<{ readonly content: string }>> {
  const rawId = input["id"];
  const rawResource = input["resource"];
  const id = typeof rawId === "string" ? rawId : "";
  const resource = typeof rawResource === "string" ? rawResource : "";
  assertNonEmptyString(id, "id");
  assertNonEmptyString(resource, "resource");
  return {
    content: [
      { type: "text", text: `Read bundled skill resource ${id}/${resource}` },
    ],
    structuredContent: {
      content: readBundledSkillResource(id, resource),
    },
  };
}

export const skillsListSpec = {
  name: "kb_skills_list",
  cliName: "skills list",
  description:
    "List bundled Kibi agent skills available for progressive disclosure. Read-only; does not mutate the KB or require Prolog.",
  businessInputSchema: { type: "object", properties: {} },
  requiresProlog: false,
  effects: ["local-read"],
  kbEffect: "read",
  execute: executeSkillsList,
} as const satisfies OperationSpec;

export const skillsLoadSpec = {
  name: "kb_skills_load",
  cliName: "skills load",
  description:
    "Load a bundled Kibi agent skill by ID, returning its manifest metadata, Markdown body, declared resources, content hash, and source type. Read-only; does not execute scripts or require Prolog.",
  businessInputSchema: {
    type: "object",
    required: ["id"],
    properties: {
      id: {
        type: "string",
        description: "Bundled skill ID to load. Example: 'kibi-usage'.",
      },
    },
  },
  requiresProlog: false,
  effects: ["local-read"],
  kbEffect: "read",
  execute: executeSkillsLoad,
} as const satisfies OperationSpec;

export const skillsReadSpec = {
  name: "kb_skills_read",
  cliName: "skills read",
  description:
    "Read a declared resource from a bundled Kibi agent skill. Resource paths are restricted to the skill manifest; arbitrary file paths are not exposed. Read-only; does not require Prolog.",
  businessInputSchema: {
    type: "object",
    required: ["id", "resource"],
    properties: {
      id: {
        type: "string",
        description: "Bundled skill ID. Example: 'kibi-usage'.",
      },
      resource: {
        type: "string",
        description:
          "Manifest-declared resource path to read. Example: 'resources/workflows.md'.",
      },
    },
  },
  requiresProlog: false,
  effects: ["local-read"],
  kbEffect: "read",
  execute: executeSkillsRead,
} as const satisfies OperationSpec;

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Config, SkillV2DirectorySource } from "@opencode-ai/sdk/v2";

/**
 * Registers Kibi's bundled skills (kibi-usage, kibi-decisions, ...) as native
 * OpenCode skills. OpenCode lists the skills of every directory named in the
 * `skills` setting of its configuration; the plugin adds the `skills`
 * directory it ships, which `scripts/sync-agent-skills.ts --target opencode`
 * mirrors from the canonical skills. The `skills` setting of OpenCode's
 * configuration is an object with `paths` and `urls` (`@opencode-ai/sdk`'s
 * `Config.skills`); there is no list form. OpenCode v2 has no configuration
 * hook for plugins: its `skill` domain takes the same directory as a
 * `{ type: "directory", path }` source (see `skillDirectorySource`).
 */

/** The directory of the skills this package ships, when it is there. */
export function bundledSkillsDirectory(
  here: string = path.dirname(fileURLToPath(import.meta.url)),
): string | undefined {
  const directory = path.resolve(here, "..", "skills");
  return fs.existsSync(directory) ? directory : undefined;
}

/**
 * The `skills` setting as OpenCode's configuration types it. Every value this
 * module writes is declared with it, so a shape the SDK does not have fails
 * the type check rather than a user's OpenCode (the setting was once written
 * as a list, which OpenCode does not read).
 */
type SkillsSetting = NonNullable<Config["skills"]>;

/** A bundled skill as the OpenCode v2 skill editor's `add` takes it (`Skill.Info`). */
export interface BundledSkill {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly path: string;
  readonly content: string;
}

function frontMatterValue(front: string, key: string): string | undefined {
  const match = new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(front);
  const raw = (match?.[1] ?? "").trim();
  if (raw === "") return undefined;
  try {
    // Only a double-quoted value parses to a string.
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "string") return parsed;
  } catch {
    // Not a JSON string: keep the text as written.
  }
  return raw.replace(/^'(.*)'$/, "$1");
}

/**
 * Reads the skills under `directory` (one folder each, with a `SKILL.md` that
 * has `name` and `description` front matter). The skill's id is its name, as
 * with OpenCode's own directory sources; `path` is the absolute `SKILL.md` and
 * `content` its body. A folder without a named `SKILL.md` is left out.
 */
export function bundledSkills(directory: string): BundledSkill[] {
  const skills: BundledSkill[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name, "SKILL.md");
    if (!entry.isDirectory() || !fs.existsSync(file)) continue;
    const parts = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)/.exec(
      fs.readFileSync(file).toString(),
    );
    if (parts === null) continue;
    // Both groups always take part in a match.
    const [, front, body] = parts as unknown as [string, string, string];
    const name = frontMatterValue(front, "name");
    if (name === undefined) continue;
    const description = frontMatterValue(front, "description");
    skills.push({
      id: name,
      name,
      ...(description !== undefined ? { description } : {}),
      path: path.resolve(file),
      content: body,
    });
  }
  return skills.sort((a, b) => a.id.localeCompare(b.id));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The OpenCode v2 skill source (`SkillV2DirectorySource`) for a directory. */
export function skillDirectorySource(directory: string): {
  readonly type: "directory";
  readonly path: string;
} {
  return {
    type: "directory",
    path: directory,
  } satisfies SkillV2DirectorySource;
}

/**
 * Adds `directory` to the `paths` of the config's `skills` setting, keeping
 * the paths and URLs already there. Returns whether the config now names it;
 * a setting of a shape OpenCode's configuration does not have (a list, a
 * text) is left as it was.
 */
export function registerKibiSkills(
  configInput: unknown,
  directory: string | undefined = bundledSkillsDirectory(),
): boolean {
  if (directory === undefined || !isRecord(configInput)) return false;
  const existing = configInput.skills;
  if (existing === undefined) {
    const created: SkillsSetting = { paths: [directory] };
    configInput.skills = created;
    return true;
  }
  if (
    isRecord(existing) &&
    (existing.paths === undefined || Array.isArray(existing.paths))
  ) {
    const paths = (existing.paths ?? []) as string[];
    if (!paths.includes(directory)) {
      const extended: SkillsSetting = {
        ...(existing as SkillsSetting),
        paths: [...paths, directory],
      };
      configInput.skills = extended;
    }
    return true;
  }
  return false;
}

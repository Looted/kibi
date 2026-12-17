import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The OpenCode v2 skill source (`SkillV2DirectorySource`) for a directory. */
export function skillDirectorySource(directory: string): {
  readonly type: "directory";
  readonly path: string;
} {
  return { type: "directory", path: directory };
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
    configInput.skills = { paths: [directory] };
    return true;
  }
  if (
    isRecord(existing) &&
    (existing.paths === undefined || Array.isArray(existing.paths))
  ) {
    const paths = (existing.paths ?? []) as unknown[];
    if (!paths.includes(directory))
      configInput.skills = { ...existing, paths: [...paths, directory] };
    return true;
  }
  return false;
}

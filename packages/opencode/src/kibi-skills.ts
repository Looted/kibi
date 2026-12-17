import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Registers Kibi's bundled skills (kibi-usage, kibi-decisions, ...) as native
 * OpenCode skills. OpenCode lists the skills of every directory named in the
 * `skills` setting of its configuration; the plugin adds the `skills`
 * directory it ships, which `scripts/sync-agent-skills.ts --target opencode`
 * mirrors from the canonical skills. The `skills` setting is either a list of
 * paths and URLs or an object with `paths` and `urls`.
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

/**
 * Adds `directory` to the config's skill locations, keeping the ones already
 * there. Returns whether the config now names it; a setting of a shape this
 * does not know is left as it was.
 */
export function registerKibiSkills(
  configInput: unknown,
  directory: string | undefined = bundledSkillsDirectory(),
): boolean {
  if (directory === undefined || !isRecord(configInput)) return false;
  const existing = configInput.skills;
  if (existing === undefined) {
    configInput.skills = [directory];
    return true;
  }
  if (Array.isArray(existing)) {
    if (!existing.includes(directory))
      configInput.skills = [...existing, directory];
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

/**
 * What counts as a configuration file and as one of its settings, shared by
 * the read hooks (which name a requirement linked to a setting when the code
 * in view reads it) and by kb_record and kb_upsert (which name the functions
 * that read the settings a requirement is linked to).
 */

/** Shortest object key taken for the name of a setting. */
const MIN_SETTING_KEY = 6;

const TEST_WORDS = new Set([
  "test",
  "tests",
  "spec",
  "specs",
  "e2e",
  "fixture",
  "fixtures",
  "mock",
  "mocks",
]);

/** The last word of a file's name says what it is: these name configuration. */
const CONFIGURATION_NAME_WORDS = new Set([
  "config",
  "configs",
  "configuration",
  "settings",
  "conf",
]);

/** Directory names that hold configuration. */
const CONFIGURATION_DIRECTORIES = new Set([
  "config",
  "configs",
  "configuration",
  "settings",
]);

/** The words of a path segment: split at punctuation and camel case. */
function pathWords(segment: string): string[] {
  return segment
    .split(/[^A-Za-z0-9]+|(?<=[a-z0-9])(?=[A-Z])/)
    .filter((word) => word !== "")
    .map((word) => word.toLowerCase());
}

/** The segments of a workspace-relative path. */
function pathSegments(file: string): string[] {
  return file.replaceAll("\\", "/").split("/");
}

/**
 * Whether a file holds configuration: the last word of its name (split at
 * punctuation and camel case, extension dropped) is config, configuration,
 * settings or conf (`config.ts`, `billing.config.ts`, `db-config.ts`,
 * `appSettings.ts`), a directory in its path is named exactly config,
 * configs, configuration or settings, or it is an `.env`-style file (`.env`,
 * `.env.production`, `prod.env`). A name that only starts with the word
 * (`config-links.ts`, `configParser.ts`) is code about configuration, not
 * configuration.
 */
export function isConfigurationFile(file: string): boolean {
  const segments = pathSegments(file);
  const name = segments.at(-1) as string;
  if (/^\.env(\.|$)/i.test(name) || /\.env$/i.test(name)) return true;
  if (
    segments
      .slice(0, -1)
      .some((segment) => CONFIGURATION_DIRECTORIES.has(segment.toLowerCase()))
  )
    return true;
  const last = pathWords(name.replace(/\.[^.]*$/, "")).at(-1);
  return last !== undefined && CONFIGURATION_NAME_WORDS.has(last);
}

/** Whether a file is a test or test support file. */
export function isTestFile(file: string): boolean {
  return pathSegments(file).some((segment) =>
    pathWords(segment).some((word) => TEST_WORDS.has(word)),
  );
}

/**
 * The property keys of at least {@link MIN_SETTING_KEY} characters an object
 * literal in `text` defines, at any depth, each once.
 */
export function settingKeys(text: string): string[] {
  const keys = new Set<string>();
  for (const match of text.matchAll(/(?:^|[\s,{])([A-Za-z_$][\w$]*)\s*:/g)) {
    const key = match[1] as string;
    if (key.length >= MIN_SETTING_KEY) keys.add(key);
  }
  return [...keys];
}

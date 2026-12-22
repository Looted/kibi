/**
 * Output of two Kibi installs is compared as text, so everything that is
 * allowed to differ between runs or between releases is replaced by a fixed
 * token first: workspace paths, release and package versions, times,
 * durations, process ids and hashes.
 */
export type NormalizeContext = Readonly<{
  /** Absolute directories and the token that stands for each, longest wins. */
  roots: readonly (readonly [directory: string, token: string])[];
  /** Version strings of the install that produced the text. */
  versions: readonly string[];
}>;

// biome-ignore lint/suspicious/noControlCharactersInRegex: the escape character starts every ANSI sequence.
const ANSI = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const CALVER = /\b20\d\d\.\d{1,2}\.\d+\b/g;
const TIMESTAMP =
  /\b\d{4}-\d\d-\d\d[T ]\d\d[:-]\d\d[:-]\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)?/g;
const DURATION = /\b\d+(?:\.\d+)?\s?(?:ms|s|sec|seconds)\b/g;
const HASH = /\b[0-9a-f]{12,}\b/g;
// Short Git object names and statement versions: eight hex digits with a letter and a digit.
const SHORT_HASH = /\b(?=[0-9a-f]*[a-f])(?=[0-9a-f]*\d)[0-9a-f]{7,11}\b/g;
// A labelled commit name is masked whatever its digits: an all-digit or
// all-letter short name slips past SHORT_HASH.
const LABELLED_COMMIT = /\b(commit:?\s+)[0-9a-f]{7,40}\b/gi;
const PID = /\b(pid[ =:]*|as |PID )(\d{2,})\b/gi;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function replaceAllLiteral(
  text: string,
  literal: string,
  token: string,
): string {
  return literal.length === 0
    ? text
    : text.replace(new RegExp(escapeRegExp(literal), "g"), token);
}

export function normalizeOutput(
  text: string,
  context: NormalizeContext,
): string {
  let result = text.replace(ANSI, "").replace(/\r\n/g, "\n");
  const roots = [...context.roots].sort((a, b) => b[0].length - a[0].length);
  for (const [directory, token] of roots) {
    result = replaceAllLiteral(result, directory, token);
    // JSON output escapes backslashes; Windows-style spellings of a root too.
    result = replaceAllLiteral(result, directory.replace(/\//g, "\\\\"), token);
  }
  for (const version of [...context.versions].sort(
    (a, b) => b.length - a.length,
  )) {
    result = replaceAllLiteral(result, version, "<version>");
  }
  result = result
    .replace(CALVER, "<release>")
    .replace(TIMESTAMP, "<time>")
    .replace(DURATION, "<duration>")
    .replace(LABELLED_COMMIT, "$1<hash>")
    .replace(HASH, "<hash>")
    .replace(SHORT_HASH, "<hash>")
    .replace(PID, "$1<pid>");
  return result
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

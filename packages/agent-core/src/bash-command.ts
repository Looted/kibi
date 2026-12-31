import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { extractPatchFilePaths } from "./path-policy.js";
import { isOwnedByWorkspace, realPathOf } from "./workspace-optin.js";

/**
 * What a Bash call touches in the workspace.
 *
 * Agents often read with `cat`/`sed -n`/`grep` and write with `sed -i`, a
 * heredoc or a short script instead of the Read and Edit tools, which bypasses
 * the file hooks. These helpers recover the workspace files a command names
 * (before it runs) and the files it changed (after it runs), so the same
 * snippets and edit tracking apply.
 */

/** Longest command scanned for paths; longer ones are scanned up to here. */
const MAX_COMMAND_CHARS = 20_000;
/** Most path candidates taken from one command. */
const MAX_CANDIDATES = 200;
/** Allowed lag between a command start and a file mtime it caused. */
const MTIME_TOLERANCE_MS = 1_000;

// One separator per split: a run of them only adds empty tokens, which are
// never path-like.
const TOKEN_SEPARATOR = /[\s;|&<>()'"`,=[\]{}]/;
const PATH_LIKE =
  /^[\w@.~/+-]*[\w-]\.[A-Za-z0-9]{1,8}$|^[\w@.~+-]*\/[\w@.~/+-]*$/;
const SEARCH_COMMAND =
  /(^|[\s;|&(])(grep|egrep|rg|ag|ack|find|fd|git\s+(grep|ls-files))(\s|$)/;
// A quote may open the script around it (`bash -lc 'cd src && ...'`).
const CD_TARGET = /(?:^|[\s;&|('"])cd\s+("[^"]+"|'[^']+'|[^\s;&|)]+)/g;

function unquote(value: string): string {
  return value.replace(/^["']|["']$/g, "");
}

/** Directories a command `cd`s into, absolute, in order. */
function* cdTargets(command: string, cwd: string): Generator<string> {
  let base = cwd;
  for (const match of command.matchAll(CD_TARGET)) {
    // The target group always takes part in a match. An empty target (`cd
    // ""`) resolves to the base itself, which adds nothing.
    const target = unquote(match[1] as string);
    if (target === "-") continue;
    base = path.resolve(base, target);
    yield base;
  }
}

/**
 * Absolute paths of existing files a command names, relative names resolved
 * against the call's cwd and any directory the command `cd`s into.
 */
export function commandFilePaths(command: string, cwd: string): string[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const bases = [cwd, ...cdTargets(scanned, cwd)];
  const found = new Set<string>();
  let candidates = 0;
  for (const token of scanned.split(TOKEN_SEPARATOR)) {
    if (!PATH_LIKE.test(token) || token.startsWith("-")) continue;
    if (++candidates > MAX_CANDIDATES) break;
    // An absolute token resolves to itself from every base.
    for (const base of bases) {
      const absolute = path.resolve(base, token);
      try {
        if (fs.statSync(absolute).isFile()) {
          found.add(absolute);
          break;
        }
      } catch {
        // Not a file from this base; try the next one.
      }
    }
  }
  return [...found];
}

/** True for a command that searches the tree (grep, rg, find, git grep). */
export function isSearchCommand(command: string): boolean {
  return SEARCH_COMMAND.test(command.slice(0, MAX_COMMAND_CHARS));
}

/**
 * Workspace-relative files git reports as modified or new (untracked, not
 * ignored) whose modification time is not older than `sinceMs`, so files left
 * dirty before the command are not attributed to it, and neither are the files
 * of a checkout nested in the workspace. Empty outside a git work tree or when
 * git fails.
 */
export function filesChangedSince(root: string, sinceMs: number): string[] {
  // ls-files prints paths relative to its cwd, so a workspace below the
  // repository root gets workspace-relative paths and only its own files.
  const listed = spawnSync(
    "git",
    ["ls-files", "--modified", "--others", "--exclude-standard", "-z"],
    { cwd: root, encoding: "utf8", timeout: 3_000 },
  );
  // Exit status 0 means git ran, and with an encoding stdout is then a string.
  if (listed.status !== 0) return [];
  const changed = new Set<string>();
  for (const relative of listed.stdout.split("\0")) {
    if (relative.length === 0) continue;
    try {
      const absolute = path.join(root, relative);
      // git lists a nested repository as its directory, and the files of a
      // nested Kibi workspace one by one: neither is this workspace's file.
      const stat = fs.statSync(absolute);
      if (
        stat.isFile() &&
        stat.mtimeMs >= sinceMs - MTIME_TOLERANCE_MS &&
        isOwnedByWorkspace(root, absolute)
      )
        changed.add(relative);
    } catch {
      // Deleted, or removed since git looked.
    }
  }
  return [...changed];
}

// Simple commands of a command line: `;`, `&&`, `||`, `|` (not the `>|`
// redirection) and newlines end one.
const SIMPLE_COMMAND_SEPARATOR = /&&|\|\||[;\n]|(?<!>)\|/g;
// `> file`, `>> file`, `>| file`, `&> file`, `&>> file`, and numbered
// redirections like `2> file` (not `2>&1`, `>&2`, `<>`, or `<<`). It runs on
// the masked copy, where a quoted target is a run of `_`.
const REDIRECT_TARGET = /(?:^|[^&<>])(?:&>>?|>>?\|?)\s*(?!&)([^\s;&|<>()]+)/g;
// sed and perl edit in place with -i (alone, bundled as -pi or -ni, or with a
// backup suffix as -i.bak) or sed's --in-place.
const IN_PLACE_FLAG = /^(-[A-Za-z]*i\S*|--in-place(=\S*)?)$/;
const IN_PLACE_EDITORS = new Set(["sed", "gsed", "perl"]);
// Words that run the next word as the command, and the shell keywords and
// grouping that open a command (`(sed ...)`, `{ sed ...; }`, `then sed ...`).
const COMMAND_PREFIXES = new Set([
  "sudo",
  "env",
  "command",
  "exec",
  "nice",
  "time",
  "xargs",
  "timeout",
  "(",
  "{",
  "then",
  "do",
  "else",
  "!",
]);
// Shells whose `-c` script is a command line of its own (`bash -lc "..."`).
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const SCRIPT_FLAG = /^-[A-Za-z]*c[A-Za-z]*$/;

/** The script of `bash -c <script>` (any shell, flags bundled), if any. */
function shellScript(words: readonly string[]): string | undefined {
  const [name, ...args] = words;
  if (!SHELLS.has(path.basename(String(name)))) return undefined;
  const flag = args.findIndex((arg) => SCRIPT_FLAG.test(arg));
  return flag === -1 ? undefined : args[flag + 1];
}

// A `#` starts a comment only where a word starts. A `)` is left out: the one
// that closes `$(…)` or `<(…)` leaves the `#` inside the word, where it runs.
const COMMENT_OPENS_AFTER = /[\s;&|(]/;

/**
 * The command with every quoted or backslash-escaped character replaced by
 * `_` and every comment by spaces, keeping its length. A `|` or `;` inside
 * `sed -i 's|a|b|'` is part of the script, not a pipe, and nothing after an
 * unquoted `#` runs, so separators and words are looked for in this copy and
 * then cut from the original at the same positions.
 */
function maskQuoted(command: string): string {
  let masked = "";
  let quote: string | null = null;
  let escaped = false;
  let comment = false;
  let previous = " ";
  // UTF-16 units, so the copy keeps the original's positions.
  for (const char of command.split("")) {
    if (comment && char !== "\n") {
      masked += " ";
    } else if (escaped) {
      escaped = false;
      masked += "_";
    } else if (quote === null && (char === "'" || char === '"')) {
      quote = char;
      masked += "_";
    } else if (char === "\\" && quote !== "'") {
      escaped = true;
      masked += "_";
    } else if (quote !== null) {
      if (char === quote) quote = null;
      masked += "_";
    } else if (char === "#" && COMMENT_OPENS_AFTER.test(previous)) {
      comment = true;
      masked += " ";
    } else {
      comment = false;
      masked += char;
    }
    previous = masked.at(-1) as string;
  }
  return masked;
}

/** The command line without its comments, which never run. */
export function stripShellComments(command: string): string {
  const masked = maskQuoted(command);
  return command
    .split("")
    .map((char, index) =>
      masked[index] === " " && !/\s/.test(char) ? " " : char,
    )
    .join("");
}

/** One simple command of a command line: its text, words and the separator before it. */
type SimpleCommand = {
  text: string;
  /** Its text with quoted characters masked (see `maskQuoted`). */
  masked: string;
  /** Where it starts in the command line. */
  start: number;
  words: string[];
  /** The separator before it (`;`, `&&`, `||`, `|` or a newline), "" first. */
  after: string;
};

/** The simple commands of a command line, quotes kept, in order. */
function* simpleCommands(
  command: string,
  masked: string,
): Generator<SimpleCommand> {
  let start = 0;
  let after = "";
  const cut = (end: number): SimpleCommand => ({
    text: command.slice(start, end),
    masked: masked.slice(start, end),
    start,
    words: [...masked.slice(start, end).matchAll(/\S+/g)].map((word) => {
      const from = start + word.index;
      return command.slice(from, from + word[0].length);
    }),
    after,
  });
  for (const separator of masked.matchAll(SIMPLE_COMMAND_SEPARATOR)) {
    yield cut(separator.index);
    start = separator.index + separator[0].length;
    after = separator[0];
  }
  yield cut(masked.length);
}

/** The words of each simple command, quotes kept, in order. */
function* simpleCommandWords(
  command: string,
  masked: string,
): Generator<string[]> {
  for (const simple of simpleCommands(command, masked)) yield simple.words;
}

function isCommandWord(word: string): boolean {
  return !COMMAND_PREFIXES.has(word) && !/^\w+=/.test(word);
}

/**
 * Where the command word starts. A flag (`xargs -0`) or a
 * duration (`timeout 5`, `5s`) right after a prefix belongs to the prefix.
 */
function commandStart(words: readonly string[]): number {
  let afterPrefix = false;
  for (const [index, word] of words.entries()) {
    if (!isCommandWord(word)) {
      afterPrefix = afterPrefix || COMMAND_PREFIXES.has(word);
      continue;
    }
    if (afterPrefix && (/^-/.test(word) || /^\d+(?:\.\d+)?[smhd]?$/.test(word)))
      continue;
    return index;
  }
  return -1;
}

/** The words with a subshell's or group's brackets taken off. */
function unbracketed(words: readonly string[]): string[] {
  return words.flatMap((word) => {
    const opened = /^\(+./.test(word) ? word.replace(/^\(+/, "") : word;
    const closed = /.\)+$/.test(opened) ? opened.replace(/\)+$/, "") : opened;
    return closed === ")" || closed === "}" ? [] : [closed];
  });
}

/** Non-flag operands of a command, skipping flags that take a separate value. */
function operandsSkipping(
  args: readonly string[],
  valueFlags: ReadonlySet<string>,
): string[] {
  const operands: string[] = [];
  let afterDoubleDash = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] as string;
    if (afterDoubleDash) {
      operands.push(arg);
      continue;
    }
    if (arg === "--") {
      afterDoubleDash = true;
      continue;
    }
    if (valueFlags.has(arg)) {
      index++;
      continue;
    }
    if (arg.startsWith("-")) continue;
    operands.push(arg);
  }
  return operands;
}

const TRUNCATE_VALUE_FLAGS = new Set(["-s", "--size", "-r", "--reference"]);
const CP_MV_VALUE_FLAGS = new Set([
  "-t",
  "--target-directory",
  "-S",
  "--suffix",
]);
const GIT_RESTORE_VALUE_FLAGS = new Set(["-s", "--source"]);

/**
 * Kinds of naming {@link writtenNames} can leave out: a plain Git restore
 * (from the index or HEAD, or of the index alone) and a removal.
 */
type Naming = "restore" | "remove";

/** Names a command line writes: redirection targets, editor/tee, and destructive commands. */
function* writtenNames(command: string, without?: Naming): Generator<string> {
  const masked = maskQuoted(command);
  for (const match of masked.matchAll(REDIRECT_TARGET)) {
    const end = match.index + match[0].length;
    // The target group always takes part in a match.
    yield unquote(command.slice(end - (match[1] as string).length, end));
  }
  for (const words of simpleCommandWords(command, masked)) {
    // Without a command word (an empty or all-prefix command) this is the
    // last word or none, which never names an editor or tee.
    const plain = unbracketed(words);
    const commandWords = plain.slice(commandStart(plain));
    const script = shellScript(commandWords);
    if (script !== undefined) {
      yield* writtenNames(unquote(script), without);
      continue;
    }
    const [name, ...args] = commandWords;
    const program = path.basename(String(name));
    // Flags are kept: commandFilePaths never reports a `-` word.
    if (
      (IN_PLACE_EDITORS.has(program) &&
        args.some((arg) => IN_PLACE_FLAG.test(arg))) ||
      program === "tee"
    ) {
      yield* args;
    } else if (program === "rm") {
      if (without !== "remove") yield* operandsSkipping(args, new Set());
    } else if (program === "truncate") {
      yield* operandsSkipping(args, TRUNCATE_VALUE_FLAGS);
    } else if (program === "mv") {
      yield* operandsSkipping(args, CP_MV_VALUE_FLAGS);
    } else if (program === "cp") {
      let targetDir: string | undefined;
      const operands: string[] = [];
      let afterDoubleDash = false;
      for (let i = 0; i < args.length; i++) {
        const arg = args[i] as string;
        if (afterDoubleDash) {
          operands.push(arg);
          continue;
        }
        if (arg === "--") {
          afterDoubleDash = true;
          continue;
        }
        if (arg === "-t" || arg === "--target-directory") {
          const next = args[i + 1];
          if (next !== undefined) targetDir = unquote(next);
          i += 1;
          continue;
        }
        if (arg.startsWith("--target-directory=")) {
          targetDir = unquote(arg.slice("--target-directory=".length));
          continue;
        }
        if (arg.startsWith("-t") && arg.length > 2) {
          targetDir = unquote(arg.slice(2));
          continue;
        }
        if (arg === "-S" || arg === "--suffix") {
          i += 1;
          continue;
        }
        if (arg.startsWith("-")) continue;
        operands.push(arg);
      }
      if (targetDir !== undefined) {
        for (const src of operands) {
          yield path.join(targetDir, path.basename(unquote(src)));
        }
      } else {
        const destination = operands.at(-1);
        if (operands.length >= 2 && destination !== undefined)
          yield destination;
      }
    } else if (program === "dd") {
      for (const arg of args) {
        const cleaned = unquote(arg);
        if (cleaned.startsWith("of=") && cleaned.length > 3)
          yield cleaned.slice(3);
      }
    } else if (program === "git") {
      const subIndex = args.findIndex((arg) => !arg.startsWith("-"));
      const sub = subIndex >= 0 ? args[subIndex] : undefined;
      const subArgs = subIndex >= 0 ? args.slice(subIndex + 1) : [];
      if (sub === "rm") {
        // With --cached the file itself stays as it was.
        if (!subArgs.includes("--cached") && without !== "remove")
          yield* operandsSkipping(subArgs, new Set());
      } else if (sub === "restore") {
        const sourced = subArgs.some((arg) => /^(?:-s|--source)/.test(arg));
        if (without !== "restore" || sourced)
          yield* operandsSkipping(subArgs, GIT_RESTORE_VALUE_FLAGS);
      } else if (sub === "checkout") {
        const dashIndex = subArgs.indexOf("--");
        const sourced = subArgs
          .slice(0, Math.max(dashIndex, 0))
          .some((arg) => !arg.startsWith("-"));
        if (dashIndex >= 0 && (without !== "restore" || sourced))
          yield* subArgs.slice(dashIndex + 1);
      }
    }
  }
}

function isDirectory(absolute: string): boolean {
  try {
    return fs.statSync(absolute).isDirectory();
  } catch {
    return false;
  }
}

/** A simple command and how the names it writes resolve to files. */
type WriteStep = {
  simple: SimpleCommand;
  /**
   * The absolute paths a name may mean there: against the directory the
   * shell is in at that point, or against every directory it may be in.
   */
  resolveAll: (name: string) => string[];
};

// `<<EOF`, `<<-EOF`, `<< 'EOF'` (not a `<<<` here-string), on the masked copy.
const HEREDOC = /(?<!<)<<(?!<)(-?)[ \t]*([^\s;&|<>()]+)/g;

/** The ranges of a command line that are here-document bodies. */
function heredocBodies(command: string, masked: string): [number, number][] {
  const bodies: [number, number][] = [];
  for (const match of masked.matchAll(HEREDOC)) {
    const wordEnd = match.index + match[0].length;
    // The delimiter word is masked when quoted; read it from the original.
    const word = command
      .slice(wordEnd - (match[2] as string).length, wordEnd)
      .replace(/["'\\]/g, "");
    const lineEnd = command.indexOf("\n", wordEnd);
    if (lineEnd === -1 || bodies.some(([, end]) => lineEnd < end)) continue;
    let at = lineEnd + 1;
    while (at <= command.length) {
      const next = command.indexOf("\n", at);
      const end = next === -1 ? command.length : next;
      const line = command.slice(at, end);
      if ((match[1] === "-" ? line.replace(/^\t+/, "") : line) === word) {
        bodies.push([lineEnd + 1, at]);
        break;
      }
      at = end + 1;
    }
  }
  return bodies;
}

/**
 * The simple commands of a command line with the directory each runs in.
 * `cd` (or `pushd`) to a plain path moves the shell; a subshell's `cd` ends
 * with the subshell and a here-document's with its body, which runs in
 * another shell, if at all. After a `cd` whose target is not a plain path
 * (`cd -`, `cd $DIR`, `popd`) a name may mean a file in the call's cwd or in
 * any directory the command line `cd`s into, and a `bash -c` script's names
 * resolve against the shell's directory and every one its script `cd`s into.
 */
function writeSteps(command: string, cwd: string): WriteStep[] {
  const masked = maskQuoted(command);
  const everywhere = [cwd, ...cdTargets(command, cwd)];
  const bodies = heredocBodies(command, masked);
  let dirs = [cwd];
  const saved: string[][] = [];
  const bodySaved = new Map<number, string[]>();
  const steps: WriteStep[] = [];
  for (const simple of simpleCommands(command, masked)) {
    for (const [index, [from, to]] of bodies.entries()) {
      if (simple.start >= to && bodySaved.has(index)) {
        dirs = bodySaved.get(index) as string[];
        bodySaved.delete(index);
      } else if (
        simple.start >= from &&
        simple.start < to &&
        !bodySaved.has(index)
      )
        bodySaved.set(index, dirs);
    }
    const opened =
      (simple.masked.match(/\(/g)?.length ?? 0) -
      (simple.masked.match(/\)/g)?.length ?? 0);
    for (let open = 0; open < opened; open++) saved.push(dirs);
    const plain = unbracketed(simple.words);
    const commandWords = plain.slice(commandStart(plain));
    const [name, target, ...rest] = commandWords;
    const script = shellScript(commandWords);
    const here =
      script === undefined
        ? dirs
        : [
            ...new Set(
              dirs.flatMap((dir) => [dir, ...cdTargets(unquote(script), dir)]),
            ),
          ];
    steps.push({
      simple,
      resolveAll: (written) => {
        const plainName = unquote(written);
        if (!plainName || plainName.startsWith("-")) return [];
        return [...new Set(here.map((dir) => path.resolve(dir, plainName)))];
      },
    });
    if (name === "cd" || name === "pushd" || name === "popd") {
      const plainTarget = target === undefined ? "" : unquote(target);
      dirs =
        name !== "popd" &&
        rest.length === 0 &&
        plainTarget !== "" &&
        !/^[-~]|[$`*?]/.test(plainTarget)
          ? [
              ...new Set(
                dirs.flatMap((dir) => {
                  const next = path.resolve(dir, plainTarget);
                  // A `cd` to a directory that does not exist fails and
                  // leaves the shell where it was.
                  return isDirectory(next) ? [next] : [dir, next];
                }),
              ),
            ]
          : everywhere;
    }
    for (let close = 0; close < -opened; close++) dirs = saved.pop() ?? dirs;
  }
  return steps;
}

/** Whether a line lies in a here-document body or is its delimiter line. */
function inBody(bodies: readonly [number, number][], at: number): boolean {
  return bodies.some(([from, to]) => at >= from && at <= to);
}

/**
 * What feeds a simple command's stdin: its here-document, else what the pipe
 * before it was fed, else its own text (arguments and here-strings).
 */
function fedText(
  command: string,
  simple: SimpleCommand,
  bodies: readonly [number, number][],
  previous: string,
): string {
  const body = /(?<!<)<<(?!<)/.test(simple.masked)
    ? // rationale: a body starts on a later line, never at its command.
      // Stryker disable next-line EqualityOperator
      bodies.find(([from]) => from > simple.start)
    : undefined;
  if (body) return command.slice(...body);
  return simple.after === "|" ? previous : simple.text;
}

/** The files each `apply_patch` call among these steps names, absolute. */
function patchedByStep(
  command: string,
  steps: readonly WriteStep[],
): Map<WriteStep, string[]> {
  const bodies = heredocBodies(command, maskQuoted(command));
  const patched = new Map<WriteStep, string[]>();
  // rationale: read only after a pipe, which always follows a command.
  // Stryker disable next-line StringLiteral
  let fed = "";
  for (const step of steps) {
    const { simple, resolveAll } = step;
    if (inBody(bodies, simple.start)) continue;
    fed = fedText(command, simple, bodies, fed);
    const plain = unbracketed(simple.words);
    const words = plain.slice(commandStart(plain));
    const script = shellScript(words);
    if (script !== undefined) {
      const inner = unquote(script);
      const [dir] = resolveAll(".") as [string];
      patched.set(step, patchedPaths(inner, writeSteps(inner, dir)));
    } else if (path.basename(String(words[0])) === "apply_patch") {
      // A patch given as an argument spans lines: read on from the call.
      const patch = fed === simple.text ? command.slice(simple.start) : fed;
      patched.set(step, extractPatchFilePaths(patch).flatMap(resolveAll));
    }
  }
  return patched;
}

/** The files the `apply_patch` calls among these steps name, absolute. */
function patchedPaths(command: string, steps: readonly WriteStep[]): string[] {
  return [...patchedByStep(command, steps).values()].flat();
}

/** The names these steps write or remove, absolute. */
function namesOf(steps: readonly WriteStep[], without?: Naming): string[] {
  return steps.flatMap(({ simple, resolveAll }) =>
    [...writtenNames(simple.text, without)].flatMap(resolveAll),
  );
}

/** Whether a removal of this name, which is no pattern, finds nothing. */
function removesNothing(absolute: string): boolean {
  return !/[*?[]/.test(absolute) && !fs.existsSync(absolute);
}

/**
 * The `.kb/` names among `wanted` that are no direct write of Kibi's
 * knowledge: files a plain Git restore only puts back as Git holds them, and
 * removals of files that are neither there nor a tracked deletion. After the
 * command ran, a missing file may be its own removal, so only restores count.
 */
function harmlessKbNames(
  steps: readonly WriteStep[],
  patched: readonly string[],
  wanted: Iterable<string>,
  alreadyRan?: boolean,
): Set<string> {
  const restoring = new Set([...namesOf(steps, "restore"), ...patched]);
  const writing = new Set([...namesOf(steps, "remove"), ...patched]);
  const harmless = new Set<string>();
  for (const absolute of wanted) {
    const at = `${absolute}${path.sep}`.indexOf(`${path.sep}.kb${path.sep}`);
    if (at === -1) continue;
    if (!restoring.has(absolute)) harmless.add(absolute);
    else if (
      !alreadyRan &&
      !writing.has(absolute) &&
      removesNothing(absolute) &&
      deletedTracked(absolute.slice(0, at), [absolute]).length === 0
    )
      harmless.add(absolute);
  }
  return harmless;
}

/** The files Git tracks under these names that are gone, absolute. */
function deletedTracked(root: string, names: readonly string[]): string[] {
  const top = realPathOf(root);
  // Git refuses the whole call for a path outside the repository.
  const inside = names
    .map((name) => path.relative(top, realPathOf(name)))
    .filter((name) => name !== "" && name.split(path.sep)[0] !== "..");
  if (inside.length === 0) return [];
  const listed = spawnSync(
    "git",
    [
      "diff",
      "--name-only",
      "--diff-filter=D",
      "--no-renames",
      "--relative",
      "-z",
      "HEAD",
      "--",
      ...inside,
    ],
    { cwd: top, encoding: "utf8", timeout: 3_000 },
  );
  if (listed.status !== 0) return [];
  return listed.stdout
    .split("\0")
    .filter((name) => name !== "")
    .map((name) => path.join(top, name));
}

/**
 * Absolute paths a command writes, whether or not the files exist yet. Text in
 * a here-document body is not a command. Say `alreadyRan` when the files on
 * disk are those the command left.
 */
export function commandCreatedPaths(
  command: string,
  cwd: string,
  alreadyRan = false,
): string[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const steps = writeSteps(scanned, cwd);
  const bodies = heredocBodies(scanned, maskQuoted(scanned));
  const commands = steps.filter(({ simple }) => !inBody(bodies, simple.start));
  const patched = patchedPaths(scanned, steps);
  const written = new Set([...namesOf(commands), ...patched]);
  for (const harmless of harmlessKbNames(
    commands,
    patched,
    written,
    alreadyRan,
  ))
    written.delete(harmless);
  return [...written];
}

/**
 * Absolute paths of the files Git tracks below `root` that a command removed
 * or moved away. Read after the command ran.
 */
export function commandDeletedPaths(
  command: string,
  cwd: string,
  root: string,
): string[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const steps = writeSteps(scanned, cwd);
  return deletedTracked(root, [
    ...namesOf(steps),
    ...patchedPaths(scanned, steps),
  ]);
}

// Words that open a branch or loop body: a command after them may not run.
const CONDITIONAL_OPENERS = new Set(["then", "else", "elif", "do"]);

/** The two operands of `cp SRC DST` or `mv SRC DST`, without a target directory. */
function copyOperands(
  program: string,
  args: readonly string[],
): [string, string] | undefined {
  if (program !== "cp" && program !== "mv") return undefined;
  if (args.some((arg) => /^(?:-t|--target-directory)/.test(arg)))
    return undefined;
  // `-n` leaves a file that exists alone: it restores nothing for sure.
  if (args.some((arg) => arg === "--no-clobber" || /^-[a-zA-Z]*n/.test(arg)))
    return undefined;
  const operands = operandsSkipping(args, CP_MV_VALUE_FLAGS);
  if (operands.length !== 2) return undefined;
  return [operands[0] as string, operands[1] as string];
}

/** Whether a command turns errexit on: `set -e`, `set -o errexit`, `bash -e`. */
function turnsOnErrexit(words: readonly string[]): boolean {
  const plain = unbracketed(words);
  const start = commandStart(plain);
  if (start === -1) return false;
  const [name, ...args] = plain.slice(start).map(unquote);
  const program = path.basename(String(name));
  if (program === "set")
    return (
      args.some((arg) => /^-[a-zA-Z]*e/.test(arg)) ||
      args.some((arg, i) => arg === "-o" && args[i + 1] === "errexit")
    );
  if (["bash", "sh", "zsh", "dash", "ksh"].includes(program))
    return (
      args.some((arg) => /^-[a-zA-Z]*e/.test(arg)) ||
      args.some((arg, i) => arg === "-o" && args[i + 1] === "errexit")
    );
  return false;
}

/**
 * The files a command changes and then puts back later in the same command
 * line, so it leaves them as they were: an edit of a file it copied (or
 * moved) to a backup first and copies or moves back from that backup, or an
 * edit followed by `git checkout -- <file>` or `git restore <file>`. The
 * restore must start a new list (after `;` or a newline, outside a branch or
 * loop body), so it runs whether the steps between them succeed or not.
 */
function revertedPaths(
  steps: readonly WriteStep[],
  patched: ReadonlyMap<WriteStep, string[]>,
): Set<string> {
  // Backup file -> the files it holds a copy of.
  const backups = new Map<string, Set<string>>();
  // File -> whether it is left changed so far.
  const changed = new Map<string, boolean>();
  // Files a `git add`, `git commit` or `git stash` kept the change of.
  const kept = new Set<string>();
  // After `exit` or `return` nothing later runs, or may not.
  let ended = false;
  // With errexit on, a failing command anywhere stops the rest.
  const errexit = steps.some(({ simple }) => turnsOnErrexit(simple.words));
  for (const step of steps) {
    const { simple, resolveAll } = step;
    const plain = unbracketed(simple.words);
    const start = commandStart(plain);
    const commandWords = start === -1 ? [] : plain.slice(start);
    const [name, ...args] = commandWords;
    const program = path.basename(String(name));
    const unconditional =
      (simple.after === "" || simple.after === ";" || simple.after === "\n") &&
      !plain
        .slice(0, Math.max(start, 0))
        .some((word) => CONDITIONAL_OPENERS.has(word));
    // What this simple command restores, and whether from Git.
    let restored: string[] = [];
    let fromGit = false;
    const copy = copyOperands(program, args);
    if (copy !== undefined) {
      const sources = resolveAll(copy[0]);
      const held = new Set(
        sources.flatMap((source) => [...(backups.get(source) ?? [])]),
      );
      restored = resolveAll(copy[1]).filter((target) => held.has(target));
    } else if (program === "git") {
      const subIndex = args.findIndex((arg) => !arg.startsWith("-"));
      const sub = args[subIndex];
      const subArgs = args.slice(subIndex + 1);
      if (sub === "restore" && !subArgs.includes("--staged")) {
        restored = operandsSkipping(subArgs, GIT_RESTORE_VALUE_FLAGS).flatMap(
          resolveAll,
        );
        fromGit = true;
      } else if (sub === "checkout" && subArgs.includes("--")) {
        restored = subArgs.slice(subArgs.indexOf("--") + 1).flatMap(resolveAll);
        fromGit = true;
      }
    }
    if (!unconditional || ended || errexit) restored = [];
    if (name === "exit" || name === "return") ended = true;
    if (
      program === "git" &&
      ["add", "commit", "stash"].includes(
        args.find((a) => !a.startsWith("-")) ?? "",
      )
    )
      for (const [file, isChanged] of changed) if (isChanged) kept.add(file);
    const restoredSet = new Set(restored);
    // What a `-c` script both changes and puts back is left as it was.
    let undone = new Set<string>();
    const script = shellScript(commandWords);
    if (script !== undefined && !errexit) {
      const inner = unquote(script);
      const [dir] = resolveAll(".") as [string];
      const innerSteps = writeSteps(inner, dir);
      undone = revertedPaths(innerSteps, patchedByStep(inner, innerSteps));
      for (const file of undone)
        if (!changed.has(file)) changed.set(file, false);
    }
    // rationale: a name no restore mentions never reaches the result.
    // Stryker disable next-line ArrayDeclaration
    const patchedHere = patched.get(step) ?? [];
    for (const written of [
      ...[...writtenNames(simple.text)].flatMap(resolveAll),
      ...patchedHere,
    ].filter((file) => !undone.has(file))) {
      backups.delete(written);
      if (!restoredSet.has(written)) changed.set(written, true);
    }
    for (const target of restoredSet) {
      // A backup copied back over a file this command never changed leaves
      // it as it was; a Git restore of one discards changes made before.
      if (kept.has(target)) changed.set(target, true);
      else if (fromGit) changed.set(target, changed.get(target) !== true);
      else changed.set(target, false);
    }
    if (copy !== undefined && restoredSet.size === 0) {
      const originals = new Set(resolveAll(copy[0]));
      for (const backup of resolveAll(copy[1]))
        if (!originals.has(backup)) backups.set(backup, originals);
    }
  }
  return new Set(
    [...changed].filter(([, isChanged]) => !isChanged).map(([file]) => file),
  );
}

/**
 * Absolute paths of existing files a command will write in place before it
 * runs: the files of `sed -i` / `perl -i`, the targets of `>` and `>>`
 * redirections, and the files `tee` writes. A subset of
 * {@link commandFilePaths}, so the hook can treat them as edits up front
 * (what must stay true) instead of reads. Quoted text (a sed script, an
 * echoed string) is never read as a separator or a redirection. A file the
 * command restores later in the same line (see `revertedPaths`) is left out.
 */
export function commandEditPaths(command: string, cwd: string): string[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const steps = writeSteps(scanned, cwd);
  const wanted = new Set<string>();
  for (const { simple, resolveAll } of steps)
    for (const target of writtenNames(simple.text))
      for (const absolute of resolveAll(target)) wanted.add(absolute);
  const patched = patchedByStep(scanned, steps);
  for (const absolute of [...patched.values()].flat()) wanted.add(absolute);
  // A file the command puts back as it was is not an edit.
  for (const absolute of revertedPaths(steps, patched)) wanted.delete(absolute);
  const patchedFiles = [...patched.values()].flat();
  for (const absolute of harmlessKbNames(steps, patchedFiles, wanted))
    wanted.delete(absolute);
  const seen = new Set(
    commandFilePaths(scanned, cwd).filter((absolute) => wanted.has(absolute)),
  );
  for (const absolute of wanted) {
    if (seen.has(absolute)) continue;
    try {
      if (fs.statSync(absolute).isFile()) seen.add(absolute);
    } catch {
      // Missing or unreadable targets are skipped.
    }
  }
  return [...seen];
}

/**
 * Hosts' shell tool names: a `sed -i` or `>` through them edits files too,
 * and a `kibi` command through them is a Kibi CLI call.
 */
export const SHELL_TOOL_NAMES: readonly string[] = [
  "Bash",
  "bash",
  "Shell",
  "shell",
  "local_shell",
  "exec_command",
  "run_shell_command",
];
const SHELL_TOOLS: ReadonlySet<string> = new Set(SHELL_TOOL_NAMES);

/**
 * The command line of a shell tool call, or undefined when the call is not
 * a shell call. Hosts pass the command as a string or an argv array; both
 * are read, and `["bash", "-lc", "<script>"]` is its script.
 */
export function shellToolCommand(
  toolName: string | undefined,
  toolInput: unknown,
): string | undefined {
  if (toolName === undefined || !SHELL_TOOLS.has(toolName)) return undefined;
  const raw =
    toolInput !== null && typeof toolInput === "object"
      ? (toolInput as { command?: unknown }).command
      : undefined;
  const argv = Array.isArray(raw)
    ? raw.filter((part): part is string => typeof part === "string")
    : undefined;
  const command =
    argv === undefined ? raw : (shellScript(argv) ?? argv.join(" "));
  return typeof command === "string" ? command : undefined;
}

/**
 * Absolute paths of existing files a shell tool call writes in place, or
 * none when the call is not a shell call.
 */
export function shellToolEditPaths(
  toolName: string | undefined,
  toolInput: unknown,
  cwd: string,
): string[] {
  const command = shellToolCommand(toolName, toolInput);
  return command === undefined ? [] : commandEditPaths(command, cwd);
}

/**
 * What a shell tool call shows of each file it names (see
 * {@link commandReadViews}), or nothing when the call is not a shell call.
 * Files the call writes in place are left out: they are edits.
 */
export function shellToolReadViews(
  toolName: string | undefined,
  toolInput: unknown,
  cwd: string,
): ShellRead[] {
  const command = shellToolCommand(toolName, toolInput);
  if (command === undefined) return [];
  const edited = new Set(commandEditPaths(command, cwd));
  return commandReadViews(command, cwd).filter(
    (view) => !edited.has(view.absolute),
  );
}

/** Lines of a file, 1-based and inclusive. */
export type ShellLineRange = { start: number; end: number };

/** How a shell search matches lines (grep, egrep, fgrep, rg). */
export type ShellGrep = {
  pattern: string;
  /** `-i`: case-insensitive. */
  ignoreCase: boolean;
  /** `-F` or fgrep: the pattern is a literal string. */
  fixed: boolean;
  /** grep without `-E`/`-P`: basic regular expression syntax. */
  basic: boolean;
  /** `-w`: the match is a whole word. */
  word: boolean;
};

/**
 * What one shell command shows of a file or directory: the lines in view
 * (`sed -n 'a,bp'`, `head`, `tail`), the lines a search matches (`grep`,
 * `rg`), or the whole file (`cat`, any other command naming it).
 */
export type ShellRead = {
  /** Absolute path of an existing file or, for a search, a directory. */
  absolute: string;
  directory: boolean;
  /** Lines in view; absent when the whole file is (or for a search). */
  focus?: ShellLineRange[];
  /** The search whose matching lines are in view. */
  grep?: ShellGrep;
};

const SEARCH_PROGRAMS = new Set(["grep", "egrep", "fgrep", "rg"]);
const WHOLE_FILE_PROGRAMS = new Set(["cat", "nl", "bat", "less", "more"]);
// grep and rg options that take the next word as their value.
const GREP_VALUE_FLAGS = new Set([
  "-A",
  "-B",
  "-C",
  "-m",
  "-g",
  "-t",
  "-T",
  "-f",
  "--glob",
  "--type",
  "--max-count",
  "--context",
  "--after-context",
  "--before-context",
  "--include",
  "--exclude",
  "--exclude-dir",
]);
const SED_PRINT = /^(\d+)(?:,(\d+|\$))?p$/;
/** Lines a `tail` with no length shows, and `head` alike. */
const DEFAULT_HEAD_LINES = 10;

/** The value of `-n N`, `-nN`, `-N` or `--lines=N`, and the words it used. */
function lineCount(
  args: readonly string[],
  index: number,
): { value: string; used: number } | undefined {
  const arg = args[index] as string;
  if (arg === "-n" || arg === "--lines") {
    const value = args[index + 1];
    return value !== undefined && /^[+-]?\d+$/.test(value)
      ? { value, used: 2 }
      : undefined;
  }
  const attached =
    /^(?:-n|--lines=)([+-]?\d+)$/.exec(arg) ?? /^-(\d+)$/.exec(arg);
  return attached ? { value: attached[1] as string, used: 1 } : undefined;
}

/** A file's text, or undefined when it cannot be read. */
export function readText(absolute: string): string | undefined {
  try {
    return fs.readFileSync(absolute, "utf8");
  } catch {
    return undefined;
  }
}

/** Number of lines of a file; an unreadable file has none. */
function fileLineCount(absolute: string): number {
  const content = readText(absolute) ?? "";
  const lines = content.split("\n").length;
  return content.endsWith("\n") || content === "" ? lines - 1 : lines;
}

type Stage = {
  /** Operand words (files or directories) the stage names. */
  operands: string[];
  /** Lines the stage keeps of what it reads, when it narrows them. */
  range?: (absolute: string) => ShellLineRange;
  grep?: ShellGrep;
  /** A recursive search with no operand searches the working directory. */
  recursive: boolean;
  whole: boolean;
};

/** One simple command of a pipeline, read as a view of the files it names. */
function readStage(words: readonly string[]): Stage | undefined {
  const [name, ...args] = words;
  const program = path.basename(String(name));
  if (program === "sed") {
    if (args.some((arg) => IN_PLACE_FLAG.test(arg))) return undefined;
    let quiet = false;
    const scripts: string[] = [];
    const operands: string[] = [];
    let expectExpr = false;
    let expectFile = false;
    let hasScriptFile = false;
    for (let index = 0; index < args.length; index++) {
      const arg = args[index] as string;
      if (expectExpr) {
        scripts.push(unquote(arg));
        expectExpr = false;
        continue;
      }
      if (expectFile) {
        expectFile = false;
        continue;
      }
      if (arg === "--") {
        operands.push(...args.slice(index + 1));
        break;
      }
      if (arg === "--quiet" || arg === "--silent") {
        quiet = true;
        continue;
      }
      if (arg === "-e" || arg === "--expression") {
        expectExpr = true;
        continue;
      }
      if (arg.startsWith("--expression=")) {
        scripts.push(unquote(arg.slice("--expression=".length)));
        continue;
      }
      if (arg === "-f" || arg === "--file") {
        expectFile = true;
        hasScriptFile = true;
        continue;
      }
      if (arg.startsWith("--file=")) {
        hasScriptFile = true;
        continue;
      }
      if (arg.startsWith("-") && arg.length > 1) {
        if (!arg.startsWith("--")) {
          const flags = arg.slice(1);
          if (flags.includes("n")) quiet = true;
          const exprPos = flags.indexOf("e");
          if (exprPos >= 0) {
            const attached = flags.slice(exprPos + 1);
            if (attached.length > 0) scripts.push(unquote(attached));
            else expectExpr = true;
          }
          const filePos = flags.indexOf("f");
          if (filePos >= 0) {
            hasScriptFile = true;
            if (filePos === flags.length - 1) expectFile = true;
          }
        }
        continue;
      }
      if (scripts.length === 0 && !hasScriptFile) scripts.push(unquote(arg));
      else operands.push(arg);
    }
    if (quiet && scripts.length === 1) {
      const print = SED_PRINT.exec(scripts[0] as string);
      if (print) {
        const start = Number(print[1]);
        const endText = print[2] ?? print[1];
        return {
          operands,
          range: (absolute) => ({
            start,
            end: endText === "$" ? fileLineCount(absolute) : Number(endText),
          }),
          recursive: false,
          whole: false,
        };
      }
    }
    return operands.length > 0
      ? { operands, recursive: false, whole: true }
      : undefined;
  }
  if (program === "head" || program === "tail") {
    let count = String(DEFAULT_HEAD_LINES);
    const operands: string[] = [];
    for (let index = 0; index < args.length; index++) {
      const arg = args[index] as string;
      if (
        arg === "-c" ||
        arg === "--bytes" ||
        /^-c.+/.test(arg) ||
        arg.startsWith("--bytes=")
      )
        return undefined;
      const found = lineCount(args, index);
      if (found) {
        count = found.value;
        index += found.used - 1;
      } else if (!arg.startsWith("-")) operands.push(arg);
    }
    const lines = Number(count.replace(/^[+-]/, ""));
    return {
      operands,
      range: (absolute) => {
        if (program === "head") {
          if (count.startsWith("-")) {
            const total = fileLineCount(absolute);
            return { start: 1, end: Math.max(0, total - lines) };
          }
          return { start: 1, end: lines };
        }
        const total = fileLineCount(absolute);
        return count.startsWith("+")
          ? { start: lines, end: total }
          : { start: Math.max(1, total - lines + 1), end: total };
      },
      recursive: false,
      whole: false,
    };
  }
  if (SEARCH_PROGRAMS.has(program)) return searchStage(program, args);
  if (WHOLE_FILE_PROGRAMS.has(program))
    return {
      operands: args.filter((arg) => !arg.startsWith("-")),
      recursive: false,
      whole: true,
    };
  return undefined;
}

/** The pattern, flags and operands of a grep, egrep, fgrep or rg command. */
function searchStage(
  program: string,
  args: readonly string[],
): Stage | undefined {
  let pattern: string | undefined;
  let ignoreCase = false;
  let fixed = program === "fgrep";
  let basic = program === "grep";
  let word = false;
  let recursive = program === "rg";
  let skipSearchView = false;
  const operands: string[] = [];
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] as string;
    if (arg === "--") {
      for (const rest of args.slice(index + 1)) {
        if (pattern === undefined) pattern = unquote(rest);
        else operands.push(rest);
      }
      break;
    }
    if (arg === "-e" || arg === "--regexp") {
      pattern = unquote(String(args[++index]));
      continue;
    }
    if (GREP_VALUE_FLAGS.has(arg)) {
      index++;
      continue;
    }
    if (arg.startsWith("--")) {
      if (arg === "--ignore-case") ignoreCase = true;
      else if (arg === "--fixed-strings") fixed = true;
      else if (arg === "--extended-regexp" || arg === "--perl-regexp")
        basic = false;
      else if (arg === "--word-regexp") word = true;
      else if (arg === "--recursive") recursive = true;
      else if (
        arg === "--invert-match" ||
        arg === "--files-without-match" ||
        arg === "--count"
      )
        skipSearchView = true;
      continue;
    }
    if (arg.startsWith("-") && arg.length > 1) {
      // Bundled short flags (`-rn`, `-inE`); a trailing value flag such as
      // `-A3` carries its value.
      for (const flag of arg.slice(1)) {
        if (flag === "i") ignoreCase = true;
        else if (flag === "F") fixed = true;
        else if (flag === "E" || flag === "P") basic = false;
        else if (flag === "w") word = true;
        else if (flag === "r" || flag === "R") recursive = true;
        else if (flag === "v" || flag === "L" || flag === "c")
          skipSearchView = true;
      }
      continue;
    }
    if (pattern === undefined) pattern = unquote(arg);
    else operands.push(arg);
  }
  if (skipSearchView) return undefined;
  return {
    operands,
    ...(pattern === undefined || pattern.length === 0
      ? {}
      : { grep: { pattern, ignoreCase, fixed, basic: basic && !fixed, word } }),
    recursive,
    whole: pattern === "",
  };
}

/** The pipelines of a command line, each a list of stages' words. */
function* pipelines(command: string): Generator<string[][]> {
  const masked = maskQuoted(command);
  const separator = /&&|\|\||[;\n]/g;
  let start = 0;
  const pieces: Array<[number, number]> = [];
  for (const match of masked.matchAll(separator)) {
    pieces.push([start, match.index]);
    start = match.index + match[0].length;
  }
  pieces.push([start, masked.length]);
  for (const [from, to] of pieces) {
    const stages: string[][] = [];
    let stageStart = from;
    const cut = (end: number) => {
      const words = [...masked.slice(stageStart, end).matchAll(/\S+/g)].map(
        (word) => {
          const at = stageStart + word.index;
          return command.slice(at, at + word[0].length);
        },
      );
      const plain = unbracketed(words);
      stages.push(plain.slice(Math.max(0, commandStart(plain))));
    };
    for (let index = from; index < to; index++) {
      if (masked[index] === "|") {
        cut(index);
        stageStart = index + 1;
      }
    }
    cut(to);
    yield stages;
  }
}

/**
 * What a shell command shows of each workspace file or directory it names,
 * before it runs: line ranges from `sed -n 'a,bp'`, `head` and `tail` (also
 * when they read a piped `cat` or `nl` of one file), the search of a `grep`
 * or `rg` (over named files, or over directories when recursive), and the
 * whole file for `cat` or any other command that names it. A file named in
 * several ways keeps its narrowest view; nothing is lost when parsing fails,
 * since every file the command names is still listed whole.
 */
export function commandReadViews(command: string, cwd: string): ShellRead[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const bases = [cwd, ...cdTargets(scanned, cwd)];
  const views = new Map<string, ShellRead>();
  const resolve = (
    word: string,
  ): { absolute: string; directory: boolean } | undefined => {
    const name = unquote(word);
    for (const base of bases) {
      const absolute = path.resolve(base, name);
      try {
        const stat = fs.statSync(absolute);
        if (stat.isFile() || stat.isDirectory())
          return { absolute, directory: stat.isDirectory() };
      } catch {
        // Not here; try the next base.
      }
    }
    return undefined;
  };
  const add = (view: ShellRead) => {
    const known = views.get(view.absolute);
    // A focused or searched view says more than a whole-file one.
    if (!known || (!known.focus && !known.grep)) views.set(view.absolute, view);
  };
  const visit = (line: string, depth: number) => {
    for (const stages of pipelines(line)) {
      let source: string | undefined;
      for (const words of stages) {
        const script = shellScript(words);
        if (script !== undefined && depth < 2) {
          visit(unquote(script), depth + 1);
          continue;
        }
        const stage = readStage(words);
        if (!stage) {
          source = undefined;
          continue;
        }
        const operands = stage.operands
          .map(resolve)
          .filter((target) => target !== undefined);
        if (stage.grep) {
          const targets =
            operands.length === 0 && stage.recursive
              ? [
                  {
                    absolute: path.resolve(bases.at(-1) as string),
                    directory: true,
                  },
                ]
              : operands;
          for (const target of targets)
            if (!target.directory || stage.recursive)
              add({ ...target, grep: stage.grep });
          if (operands.length === 0 && source)
            add({ absolute: source, directory: false, grep: stage.grep });
          source = undefined;
          continue;
        }
        const files = operands.filter((target) => !target.directory);
        if (stage.range) {
          const targets =
            files.length === 0 && source
              ? [{ absolute: source, directory: false }]
              : files;
          for (const target of targets)
            add({ ...target, focus: [stage.range(target.absolute)] });
          source = undefined;
          continue;
        }
        for (const target of files) add(target);
        source =
          files.length === 1
            ? (files[0] as { absolute: string }).absolute
            : undefined;
      }
    }
  };
  visit(scanned, 0);
  return [...views.values()];
}

/**
 * The `--level` value a shell command passes to `kibi init` (including via
 * `npx`, `bun`, `node`, or `bash -c`), or undefined when the command does not
 * invoke `kibi init --level`.
 */
export function kibiInitLevelTarget(command: string): string | undefined {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const find = (line: string, depth: number): string | undefined => {
    for (const stages of pipelines(line)) {
      for (const words of stages) {
        const script = shellScript(words);
        if (script !== undefined && depth < 2) {
          const nested = find(unquote(script), depth + 1);
          if (nested !== undefined) return nested;
          continue;
        }
        const cleaned = words.map(unquote);
        const initIndex = cleaned.findIndex(
          (word, index) =>
            word === "init" &&
            index > 0 &&
            /(?:^|[\\/])kibi(?:\.[cm]?js)?$/.test(cleaned[index - 1] as string),
        );
        if (initIndex < 0) continue;
        for (let index = initIndex + 1; index < cleaned.length; index++) {
          const arg = cleaned[index] as string;
          if (arg === "--level") {
            const value = cleaned[index + 1];
            if (value !== undefined && value.length > 0) return value;
          } else if (arg.startsWith("--level=")) {
            const value = arg.slice("--level=".length);
            if (value.length > 0) return value;
          }
        }
      }
    }
    return undefined;
  };
  return find(scanned, 0);
}

/** A `kibi check` a command line runs; no source files means the whole workspace. */
export type ShellKibiCheck = {
  sourceFiles: string[];
  /** Absolute paths the line edits after the check, which it did not judge. */
  editedAfter: string[];
};

/** The first JSON object in `text`; throws when there is none. */
function jsonRequest(text: string): Record<string, unknown> {
  return JSON.parse(
    text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1),
  ) as Record<string, unknown>;
}

/** Whether a JSON request only probes named rules, judging no change. */
function isRuleProbe(text: string): boolean {
  let probe = false;
  try {
    const request = jsonRequest(text);
    probe =
      request.rules !== undefined &&
      request.changed !== true &&
      request.sourceFiles === undefined;
  } catch {
    // The input is not visible here, so nothing says it only probes.
  }
  return probe;
}

/** The `sourceFiles` of the first JSON object in `text`, or none. */
function jsonSourceFiles(text: string): string[] {
  try {
    const { sourceFiles } = jsonRequest(text);
    return Array.isArray(sourceFiles)
      ? sourceFiles.filter((file): file is string => typeof file === "string")
      : [];
  } catch {
    // The input is not visible here (a file, a variable, escaped text).
    return [];
  }
}

/**
 * Whether a `kibi check` command judges the files as edited here. One of the
 * index (`--staged`) or of a commit range (`--base`) says nothing about
 * them, so it leaves pending edits pending.
 */
export function checksWorkingTree(command: string): boolean {
  // One simple command at a time: a `git diff --staged` beside the check says
  // nothing about what the check judges.
  const lines = stripShellComments(command).replace(/\\\n/g, " ");
  return !lines.split(/[;&|\n]/).some((part) => {
    const words = part.split(/\s/);
    const at = words.indexOf("check");
    return at >= 0 && words.slice(at + 1).some(judgesElsewhere);
  });
}

function judgesElsewhere(word: string): boolean {
  return /^--(?:staged|base)(?:=|$)/.test(word);
}

/** The same question for a `kb_check` request, as MCP or `--input` sends it. */
export function requestChecksWorkingTree(
  request: Readonly<Record<string, unknown>>,
): boolean {
  return request.staged !== true && request.base === undefined;
}

/** Whether a JSON request on `--input` judges the index or a commit range. */
function inputChecksElsewhere(text: string): boolean {
  let elsewhere = false;
  try {
    elsewhere = !requestChecksWorkingTree(jsonRequest(text));
  } catch {
    // The input is not visible here, so nothing says what it judges.
  }
  return elsewhere;
}

/** The arguments of a simple command that runs `kibi check`, if it does. */
function kibiCheckArgs(words: readonly string[]): string[] | undefined {
  let [program, ...args] = words;
  // Words that run the project-local CLI (`npx --no-install kibi`).
  if (["npx", "bunx", "bun", "pnpm", "yarn", "npm"].includes(String(program))) {
    while (
      args[0]?.startsWith("-") ||
      ["run", "exec", "x"].includes(String(args[0]))
    )
      args.shift();
    [program, ...args] = args;
  }
  const [subcommand, ...rest] = args;
  return path.basename(String(program)) === "kibi" && subcommand === "check"
    ? rest.map(unquote)
    : undefined;
}

// A lone `&`, not part of `&&`, `2>&1` or `&>`, on the masked copy.
const BACKGROUND = /(?<![<>&])&(?![>&])/;

/**
 * Whether the command line can only exit successfully when the simple command
 * at `index` did: nothing negates, backgrounds or pipes it away, it does not
 * run only after a failure, and only `&&` chains follow it.
 */
function statusShown(
  steps: readonly WriteStep[],
  index: number,
  bodies: readonly [number, number][],
): boolean {
  const { simple } = steps[index] as WriteStep;
  const plain = unbracketed(simple.words);
  if (
    simple.after === "||" ||
    plain.slice(0, commandStart(plain)).includes("!") ||
    BACKGROUND.test(simple.masked)
  )
    return false;
  // The separator before a run of empty segments (`;` then `}`).
  let pending: string | undefined;
  let next = true;
  for (const { simple: later } of steps.slice(index + 1)) {
    // Here-document bodies and their delimiter lines are not commands.
    if (inBody(bodies, later.start)) continue;
    const separator = pending ?? later.after;
    const [first] = unbracketed(later.words);
    if (first === undefined || first.startsWith("#")) {
      pending = separator;
      continue;
    }
    if (BACKGROUND.test(later.masked)) return false;
    // A pipe right after the check reports the pipeline's last status.
    if (separator === "|" ? next : separator !== "&&") return false;
    pending = undefined;
    next = false;
  }
  return true;
}

/**
 * The `kibi check` runs of a command line whose success its exit status shows,
 * read from its simple commands, so text that only mentions the command (an
 * `echo`, a heredoc body) is none. Source files come from `--changed <paths>`
 * or from the JSON a pipe or heredoc feeds `--input -`. A `--staged` or
 * `--base` check is none: it judges the index or a commit range. Files removed later in the line are
 * looked up below `root`.
 */
export function shellKibiChecks(
  command: string,
  // rationale: an empty directory resolves names as "." does.
  // Stryker disable next-line StringLiteral
  cwd = ".",
  root = cwd,
): ShellKibiCheck[] {
  const scanned = command.slice(0, MAX_COMMAND_CHARS);
  const bodies = heredocBodies(scanned, maskQuoted(scanned));
  const steps = writeSteps(scanned, cwd);
  const checks: ShellKibiCheck[] = [];
  // rationale: read only after a pipe, which always follows a command.
  // Stryker disable next-line StringLiteral
  let fed = "";
  for (const [index, { simple, resolveAll }] of steps.entries()) {
    if (inBody(bodies, simple.start)) continue;
    fed = fedText(scanned, simple, bodies, fed);
    const plain = unbracketed(simple.words);
    const words = plain.slice(commandStart(plain));
    const found: ShellKibiCheck[] = [];
    const script = shellScript(words);
    if (script !== undefined) {
      const [dir] = resolveAll(".") as [string];
      found.push(...shellKibiChecks(unquote(script), dir, root));
    }
    const args = kibiCheckArgs(words);
    // With these flags `kibi check` answers without judging the files edited
    // here.
    const inert = ["--help", "-h", "--schema", "--certificates"];
    if (
      args &&
      !args.some((arg) => inert.includes(arg) || judgesElsewhere(arg))
    ) {
      const sourceFiles: string[] = [];
      const changed = args.indexOf("--changed");
      // A run of named rules alone judges no change, as over MCP.
      let probe =
        changed === -1 && args.some((arg) => /^--rules(?:=|$)/.test(arg));
      if (changed !== -1) {
        for (const arg of args.slice(changed + 1)) {
          if (arg.startsWith("-") || /[<>]/.test(arg)) break;
          sourceFiles.push(arg);
        }
      }
      if (args.includes("--input")) {
        sourceFiles.push(...jsonSourceFiles(fed));
        probe ||= isRuleProbe(fed) || inputChecksElsewhere(fed);
      }
      if (!probe) found.push({ sourceFiles, editedAfter: [] });
    }
    // rationale: without a check the rest only finds paths nobody reads.
    // Stryker disable next-line ConditionalExpression
    if (found.length === 0 || !statusShown(steps, index, bodies)) continue;
    const later = steps.slice(index + 1);
    const names = namesOf(later);
    const editedAfter = [
      ...names,
      ...patchedPaths(scanned, later),
      ...deletedTracked(root, names),
    ];
    for (const check of found)
      checks.push({
        sourceFiles: check.sourceFiles,
        editedAfter: [...check.editedAfter, ...editedAfter],
      });
  }
  return checks;
}

/** The words of `gh` in one simple command, after `gh` itself; undefined otherwise. */
function ghArguments(words: readonly string[]): string[] | undefined {
  const bare = unbracketed(words);
  const at = commandStart(bare);
  if (at === -1 || path.basename(unquote(bare[at] as string)) !== "gh")
    return undefined;
  return bare.slice(at + 1).map(unquote);
}

/** True when `gh api` arguments create a pull request or take one out of draft. */
function apiOpensPullRequest(args: readonly string[]): boolean {
  const joined = args.join(" ");
  if (/\b(createPullRequest|markPullRequestReadyForReview)\b/.test(joined))
    return true;
  const collection = args.some((arg) =>
    /(^|\/)repos\/[^/]+\/[^/]+\/pulls\/?$/.test(arg),
  );
  const one = args.some((arg) =>
    /(^|\/)repos\/[^/]+\/[^/]+\/pulls\/[^/]+\/?$/.test(arg),
  );
  if (!collection && !one) return false;
  const method = /(?:-X|--method)[ =]?([A-Za-z]+)/.exec(joined)?.[1];
  const sendsFields = args.some((arg) =>
    /^(-f|-F|--field|--raw-field|--input)/.test(arg),
  );
  // Without a method flag, gh sends POST as soon as it has a field.
  // rationale: any verb that is neither POST nor PATCH opens nothing, as GET.
  // Stryker disable next-line StringLiteral
  const readVerb = "GET";
  const verb = (method ?? (sendsFields ? "POST" : readVerb)).toUpperCase();
  if (collection) return verb === "POST";
  return (
    (verb === "PATCH" || verb === "POST") && /\bdraft=false\b/.test(joined)
  );
}

/**
 * True when a command line opens a pull request or marks one ready for
 * review: `gh pr create`, `gh pr ready` (not `--undo`), or the `gh api` calls
 * that do either. A command that only names them in a quoted argument does not.
 */
export function commandOpensPullRequest(command: string): boolean {
  for (const words of simpleCommandWords(command, maskQuoted(command))) {
    const script = shellScript(unbracketed(words).map(unquote));
    if (script !== undefined && commandOpensPullRequest(script)) return true;
    const args = ghArguments(words);
    if (args === undefined) continue;
    const operands = operandsSkipping(
      args,
      new Set(["-R", "--repo", "--hostname"]),
    );
    if (operands[0] === "api") {
      if (apiOpensPullRequest(args)) return true;
      continue;
    }
    if (operands[0] !== "pr") continue;
    if (operands[1] === "create") return true;
    if (operands[1] === "ready" && !args.includes("--undo")) return true;
  }
  return false;
}
